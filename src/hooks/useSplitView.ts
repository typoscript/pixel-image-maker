import { useCallback, useState } from 'react';
import type { SplitDropZone, SplitLayout } from '../types';
import {
  assignPaneDocument,
  createInitialSplitLayout,
  findPaneByDocumentId,
  findSplitPane,
  getAdjacentSplitPane,
  movePaneInLayout,
  removeDocumentFromLayout,
  removePaneFromLayout,
  splitPaneInLayout,
  syncSplitNodeCounterFromLayout,
} from '../utils/splitLayout';

export interface UseSplitViewParams {
  activeDocumentId: string;
  onBeforeFocusChange: () => void;
  onSelectWorkspaceDocument: (documentId: string) => void;
  onCloseWorkspaceDocument: (documentId: string) => void;
  onPrevWorkspaceDocument: () => void;
  onNextWorkspaceDocument: () => void;
}

export interface UseSplitViewResult {
  splitLayout: SplitLayout | null;
  draggingTabId: string | null;
  setDraggingTabId: (documentId: string | null) => void;
  restoreSplitLayout: (layout: SplitLayout | null) => void;
  selectDocument: (documentId: string) => void;
  closeDocument: (documentId: string) => void;
  syncCreatedDocument: (documentId: string) => void;
  dropTabToSplit: (
    droppedDocId: string,
    targetPaneId: string | null,
    zone: SplitDropZone,
  ) => void;
  moveSplitPane: (
    sourcePaneId: string,
    targetPaneId: string,
    zone: SplitDropZone,
  ) => void;
  focusPane: (paneId: string) => void;
  assignPaneDocument: (paneId: string, documentId: string) => void;
  closeSplitPane: (paneId: string) => void;
  prevDocumentOrPane: () => void;
  nextDocumentOrPane: () => void;
}

/**
 * Coordinates multi-pane Split View state alongside the workspace document list,
 * enforcing duplicate-tab prevention, pane drag rearrangement, and keeping the
 * active split pane synchronized when tabs are selected, created, or closed.
 */
export function useSplitView({
  activeDocumentId,
  onBeforeFocusChange,
  onSelectWorkspaceDocument,
  onCloseWorkspaceDocument,
  onPrevWorkspaceDocument,
  onNextWorkspaceDocument,
}: UseSplitViewParams): UseSplitViewResult {
  const [splitLayout, setSplitLayout] = useState<SplitLayout | null>(null);
  const [draggingTabId, setDraggingTabId] = useState<string | null>(null);

  const restoreSplitLayout = useCallback((layout: SplitLayout | null) => {
    syncSplitNodeCounterFromLayout(layout);
    setDraggingTabId(null);
    setSplitLayout(layout);
  }, []);

  const selectDocument = useCallback(
    (documentId: string) => {
      onBeforeFocusChange();
      setSplitLayout((prev) => {
        if (!prev) {
          return null;
        }
        const existingPane = findPaneByDocumentId(prev.root, documentId);
        if (existingPane) {
          return { ...prev, activePaneId: existingPane.id };
        }
        return assignPaneDocument(prev, prev.activePaneId, documentId);
      });
      onSelectWorkspaceDocument(documentId);
    },
    [onBeforeFocusChange, onSelectWorkspaceDocument],
  );

  const syncCreatedDocument = useCallback((documentId: string) => {
    setSplitLayout((prev) =>
      prev ? assignPaneDocument(prev, prev.activePaneId, documentId) : null,
    );
  }, []);

  const closeDocument = useCallback(
    (documentId: string) => {
      const nextSplit = splitLayout
        ? removeDocumentFromLayout(splitLayout, documentId)
        : null;
      if (splitLayout) {
        setSplitLayout(nextSplit?.layout ?? null);
      }
      onCloseWorkspaceDocument(documentId);
      if (nextSplit?.fallbackDocumentId && nextSplit.fallbackDocumentId !== documentId) {
        onSelectWorkspaceDocument(nextSplit.fallbackDocumentId);
      }
    },
    [splitLayout, onCloseWorkspaceDocument, onSelectWorkspaceDocument],
  );

  const dropTabToSplit = useCallback(
    (droppedDocId: string, targetPaneId: string | null, zone: SplitDropZone) => {
      setDraggingTabId(null);

      if (!splitLayout) {
        if (droppedDocId === activeDocumentId) {
          return;
        }
        const initial = createInitialSplitLayout(
          activeDocumentId,
          droppedDocId,
          zone,
        );
        if (!initial) {
          return;
        }
        onBeforeFocusChange();
        setSplitLayout(initial);
        onSelectWorkspaceDocument(droppedDocId);
        return;
      }

      if (findPaneByDocumentId(splitLayout.root, droppedDocId)) {
        return;
      }
      if (!targetPaneId) {
        return;
      }
      onBeforeFocusChange();
      setSplitLayout((prev) =>
        prev ? splitPaneInLayout(prev, targetPaneId, droppedDocId, zone) : null,
      );
      onSelectWorkspaceDocument(droppedDocId);
    },
    [splitLayout, activeDocumentId, onBeforeFocusChange, onSelectWorkspaceDocument],
  );

  const moveSplitPane = useCallback(
    (sourcePaneId: string, targetPaneId: string, zone: SplitDropZone) => {
      if (!splitLayout || sourcePaneId === targetPaneId) {
        return;
      }
      const sourcePane = findSplitPane(splitLayout.root, sourcePaneId);
      if (!sourcePane) {
        return;
      }
      onBeforeFocusChange();
      setSplitLayout((prev) =>
        prev ? movePaneInLayout(prev, sourcePaneId, targetPaneId, zone) : null,
      );
      onSelectWorkspaceDocument(sourcePane.documentId);
    },
    [splitLayout, onBeforeFocusChange, onSelectWorkspaceDocument],
  );

  const focusPane = useCallback(
    (paneId: string) => {
      if (!splitLayout || splitLayout.activePaneId === paneId) {
        return;
      }
      const targetPane = findSplitPane(splitLayout.root, paneId);
      if (!targetPane) {
        return;
      }
      onBeforeFocusChange();
      setSplitLayout((prev) => (prev ? { ...prev, activePaneId: paneId } : null));
      onSelectWorkspaceDocument(targetPane.documentId);
    },
    [splitLayout, onBeforeFocusChange, onSelectWorkspaceDocument],
  );

  const assignPaneDocumentById = useCallback(
    (paneId: string, documentId: string) => {
      onBeforeFocusChange();
      setSplitLayout((prev) =>
        prev ? assignPaneDocument(prev, paneId, documentId) : null,
      );
      onSelectWorkspaceDocument(documentId);
    },
    [onBeforeFocusChange, onSelectWorkspaceDocument],
  );

  const closeSplitPane = useCallback(
    (closingPaneId: string) => {
      onBeforeFocusChange();
      if (!splitLayout) {
        return;
      }
      const result = removePaneFromLayout(splitLayout, closingPaneId);
      setSplitLayout(result.layout);
      if (result.fallbackDocumentId) {
        onSelectWorkspaceDocument(result.fallbackDocumentId);
      }
    },
    [splitLayout, onBeforeFocusChange, onSelectWorkspaceDocument],
  );

  const prevDocumentOrPane = useCallback(() => {
    onBeforeFocusChange();
    if (splitLayout) {
      const prevPane = getAdjacentSplitPane(splitLayout, -1);
      if (prevPane) {
        focusPane(prevPane.id);
      }
      return;
    }
    onPrevWorkspaceDocument();
  }, [splitLayout, focusPane, onBeforeFocusChange, onPrevWorkspaceDocument]);

  const nextDocumentOrPane = useCallback(() => {
    onBeforeFocusChange();
    if (splitLayout) {
      const nextPane = getAdjacentSplitPane(splitLayout, 1);
      if (nextPane) {
        focusPane(nextPane.id);
      }
      return;
    }
    onNextWorkspaceDocument();
  }, [splitLayout, focusPane, onBeforeFocusChange, onNextWorkspaceDocument]);

  return {
    splitLayout,
    draggingTabId,
    setDraggingTabId,
    restoreSplitLayout,
    selectDocument,
    closeDocument,
    syncCreatedDocument,
    dropTabToSplit,
    moveSplitPane,
    focusPane,
    assignPaneDocument: assignPaneDocumentById,
    closeSplitPane,
    prevDocumentOrPane,
    nextDocumentOrPane,
  };
}
