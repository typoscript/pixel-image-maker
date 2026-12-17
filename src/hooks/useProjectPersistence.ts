import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, RefObject } from 'react';
import type { CanvasDocument, SplitLayout } from '../types';
import {
  loadAutoSaveProject,
  saveAutoSaveProject,
} from '../utils/projectAutoSaveDb';
import {
  downloadProjectFile,
  parseProjectJson,
  serializeWorkspaceToProject,
} from '../utils/projectStorage';
import type { StatusNotice } from './useStatusNotice';

export type AutoSaveState = 'idle' | 'saving' | 'saved' | 'restored';

export interface UseProjectPersistenceOptions {
  documents: readonly CanvasDocument[];
  activeDocumentId: string;
  activeDocumentName: string;
  splitLayout: SplitLayout | null;
  notice: StatusNotice | null;
  showNotice: (kind: 'info' | 'error', text: string) => void;
  restoreWorkspace: (
    documents: CanvasDocument[],
    activeDocumentId: string,
  ) => void;
  restoreSplitLayout: (layout: SplitLayout | null) => void;
  onBeforeProjectLoad: () => void;
  /**
   * Synchronously flushes any transient floating selection before saving and returns
   * the up-to-date document list so downloaded `.pim.json` files never miss uncommitted edits.
   */
  prepareDocumentsForSave: () => readonly CanvasDocument[];
}

export interface UseProjectPersistenceResult {
  fileInputRef: RefObject<HTMLInputElement | null>;
  saveStatusText: string | null;
  saveStatusIsError: boolean;
  openProjectFilePicker: () => void;
  saveProjectFile: () => void;
  handleProjectFileSelected: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
}

const AUTOSAVE_DEBOUNCE_MS = 600;

/**
 * Manages IndexedDB/localStorage auto-save hydration, debounced persistence,
 * and portable `.pim.json` open/save workflows.
 */
export function useProjectPersistence({
  documents,
  activeDocumentId,
  activeDocumentName,
  splitLayout,
  notice,
  showNotice,
  restoreWorkspace,
  restoreSplitLayout,
  onBeforeProjectLoad,
  prepareDocumentsForSave,
}: UseProjectPersistenceOptions): UseProjectPersistenceResult {
  const [hasHydratedAutoSave, setHasHydratedAutoSave] = useState<boolean>(false);
  const [autoSaveState, setAutoSaveState] = useState<AutoSaveState>('idle');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const skipInitialAutoSaveRef = useRef<boolean>(true);

  // Restore auto-saved workspace from IndexedDB / localStorage on startup.
  useEffect(() => {
    let cancelled = false;
    void loadAutoSaveProject().then((restored) => {
      if (cancelled) {
        return;
      }
      if (restored) {
        restoreWorkspace(restored.documents, restored.activeDocumentId);
        restoreSplitLayout(restored.splitLayout);
        setAutoSaveState('restored');
      }
      setHasHydratedAutoSave(true);
    });
    return () => {
      cancelled = true;
    };
  }, [restoreWorkspace, restoreSplitLayout]);

  // Debounced automatic persistence whenever workspace documents or split layout change.
  useEffect(() => {
    if (!hasHydratedAutoSave) {
      return;
    }
    if (skipInitialAutoSaveRef.current) {
      skipInitialAutoSaveRef.current = false;
      return;
    }

    setAutoSaveState('saving');
    const timer = window.setTimeout(() => {
      const project = serializeWorkspaceToProject(
        documents,
        activeDocumentId,
        splitLayout,
      );
      void saveAutoSaveProject(project).then(() => {
        setAutoSaveState('saved');
      });
    }, AUTOSAVE_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [hasHydratedAutoSave, documents, activeDocumentId, splitLayout]);

  const saveProjectFile = useCallback(() => {
    const documentsToSave = prepareDocumentsForSave();
    const project = serializeWorkspaceToProject(
      documentsToSave,
      activeDocumentId,
      splitLayout,
    );
    void saveAutoSaveProject(project);
    downloadProjectFile(project, activeDocumentName);
    setAutoSaveState('saved');
    showNotice('info', `Saved ${activeDocumentName}.pim.json`);
  }, [
    prepareDocumentsForSave,
    activeDocumentId,
    activeDocumentName,
    splitLayout,
    showNotice,
  ]);

  const openProjectFilePicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleProjectFileSelected = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) {
        return;
      }

      try {
        const text = await file.text();
        const parsed = parseProjectJson(text);
        if (!parsed.ok) {
          showNotice('error', parsed.error);
          return;
        }

        onBeforeProjectLoad();
        restoreWorkspace(parsed.data.documents, parsed.data.activeDocumentId);
        restoreSplitLayout(parsed.data.splitLayout);
        const snapshot = serializeWorkspaceToProject(
          parsed.data.documents,
          parsed.data.activeDocumentId,
          parsed.data.splitLayout,
        );
        void saveAutoSaveProject(snapshot);
        setAutoSaveState('saved');
        showNotice('info', `Loaded ${file.name}`);
      } catch {
        showNotice('error', 'Could not read the selected project file.');
      }
    },
    [onBeforeProjectLoad, restoreWorkspace, restoreSplitLayout, showNotice],
  );

  const saveStatusText = notice
    ? notice.text
    : autoSaveState === 'saving'
      ? 'Saving...'
      : autoSaveState === 'saved'
        ? 'Auto-saved'
        : autoSaveState === 'restored'
          ? 'Session restored'
          : null;

  return {
    fileInputRef,
    saveStatusText,
    saveStatusIsError: notice?.kind === 'error',
    openProjectFilePicker,
    saveProjectFile,
    handleProjectFileSelected,
  };
}
