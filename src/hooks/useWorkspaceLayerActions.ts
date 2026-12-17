import { useCallback } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { pushLayerHistorySnapshot } from '../engine/history';
import {
  addLayer,
  areLayerStacksEqual,
  cloneLayerStack,
  deleteLayer,
  duplicateLayer,
  flattenVisibleLayers,
  mergeLayerDown,
  moveLayer,
  renameLayer,
  reorderLayer,
  selectLayer,
  setLayerAlphaLock,
  setLayerBlendMode,
  setLayerOpacity,
  setLayerVisibility,
  soloLayerVisibility,
} from '../engine/layers';
import type { CanvasDocument, LayerBlendMode, LayerStack } from '../types';
import { updateDocumentInWorkspace } from '../utils/workspaceState';
import type { WorkspaceState } from '../utils/workspaceState';

export interface OpacityPreviewBase {
  documentId: string;
  stack: LayerStack;
}

export interface UseWorkspaceLayerActionsOptions {
  setWorkspace: Dispatch<SetStateAction<WorkspaceState>>;
  opacityBaseRef: MutableRefObject<OpacityPreviewBase | null>;
  updateDocumentById: (
    documentId: string,
    updater: (doc: CanvasDocument) => CanvasDocument,
  ) => void;
  updateActiveDocument: (updater: (doc: CanvasDocument) => CanvasDocument) => void;
  pushActiveStackChange: (
    transform: (stack: LayerStack) => LayerStack,
    resetZoom?: boolean,
  ) => void;
}

export interface UseWorkspaceLayerActionsResult {
  selectActiveLayer: (layerId: string) => void;
  addNewLayer: () => void;
  duplicateLayerById: (layerId: string) => void;
  deleteLayerById: (layerId: string) => void;
  renameLayerById: (layerId: string, nextName: string) => void;
  toggleLayerVisibility: (layerId: string, visible: boolean) => void;
  soloLayerById: (layerId: string) => void;
  toggleLayerAlphaLock: (layerId: string, alphaLock: boolean) => void;
  changeLayerBlendMode: (layerId: string, blendMode: LayerBlendMode) => void;
  previewLayerOpacity: (layerId: string, opacity: number) => void;
  commitLayerOpacity: () => void;
  moveLayerById: (layerId: string, direction: 'up' | 'down') => void;
  reorderLayerById: (
    sourceLayerId: string,
    targetLayerId: string,
    position: 'above' | 'below',
  ) => void;
  mergeLayerDownById: (layerId: string) => void;
  flattenLayers: () => void;
}

/**
 * Encapsulates per-document layer CRUD actions and single-snapshot opacity
 * slider preview/commit behavior for `useWorkspaceDocuments`.
 */
export function useWorkspaceLayerActions({
  setWorkspace,
  opacityBaseRef,
  updateDocumentById,
  updateActiveDocument,
  pushActiveStackChange,
}: UseWorkspaceLayerActionsOptions): UseWorkspaceLayerActionsResult {
  const selectActiveLayer = useCallback(
    (layerId: string) => {
      opacityBaseRef.current = null;
      updateActiveDocument((doc) => ({
        ...doc,
        history: {
          ...doc.history,
          present: selectLayer(doc.history.present, layerId),
        },
      }));
    },
    [opacityBaseRef, updateActiveDocument],
  );

  const addNewLayer = useCallback(() => {
    pushActiveStackChange((stack) => addLayer(stack));
  }, [pushActiveStackChange]);

  const duplicateLayerById = useCallback(
    (layerId: string) => {
      pushActiveStackChange((stack) => duplicateLayer(stack, layerId));
    },
    [pushActiveStackChange],
  );

  const deleteLayerById = useCallback(
    (layerId: string) => {
      pushActiveStackChange((stack) => deleteLayer(stack, layerId));
    },
    [pushActiveStackChange],
  );

  const renameLayerById = useCallback(
    (layerId: string, nextName: string) => {
      pushActiveStackChange((stack) => renameLayer(stack, layerId, nextName));
    },
    [pushActiveStackChange],
  );

  const toggleLayerVisibility = useCallback(
    (layerId: string, visible: boolean) => {
      pushActiveStackChange((stack) => setLayerVisibility(stack, layerId, visible));
    },
    [pushActiveStackChange],
  );

  const soloLayerById = useCallback(
    (layerId: string) => {
      pushActiveStackChange((stack) => soloLayerVisibility(stack, layerId));
    },
    [pushActiveStackChange],
  );

  const toggleLayerAlphaLock = useCallback(
    (layerId: string, alphaLock: boolean) => {
      pushActiveStackChange((stack) => setLayerAlphaLock(stack, layerId, alphaLock));
    },
    [pushActiveStackChange],
  );

  const changeLayerBlendMode = useCallback(
    (layerId: string, blendMode: LayerBlendMode) => {
      pushActiveStackChange((stack) => setLayerBlendMode(stack, layerId, blendMode));
    },
    [pushActiveStackChange],
  );

  // Live opacity preview without spamming undo history during slider drag.
  const previewLayerOpacity = useCallback(
    (layerId: string, opacity: number) => {
      setWorkspace((prev) => {
        const currentDoc = prev.documents.find((doc) => doc.id === prev.activeDocumentId);
        if (!currentDoc) {
          return prev;
        }

        if (
          !opacityBaseRef.current ||
          opacityBaseRef.current.documentId !== currentDoc.id
        ) {
          opacityBaseRef.current = {
            documentId: currentDoc.id,
            stack: cloneLayerStack(currentDoc.history.present),
          };
        }

        const nextPresent = setLayerOpacity(currentDoc.history.present, layerId, opacity);
        if (nextPresent === currentDoc.history.present) {
          return prev;
        }

        return updateDocumentInWorkspace(prev, currentDoc.id, (doc) => ({
          ...doc,
          history: {
            ...doc.history,
            present: nextPresent,
          },
        }));
      });
    },
    [setWorkspace, opacityBaseRef],
  );

  const commitLayerOpacity = useCallback(() => {
    const baseEntry = opacityBaseRef.current;
    opacityBaseRef.current = null;
    if (!baseEntry) {
      return;
    }

    updateDocumentById(baseEntry.documentId, (doc) => {
      if (areLayerStacksEqual(baseEntry.stack, doc.history.present)) {
        return doc;
      }
      const historyWithBase = {
        ...doc.history,
        present: baseEntry.stack,
      };
      return {
        ...doc,
        history: pushLayerHistorySnapshot(historyWithBase, doc.history.present),
      };
    });
  }, [opacityBaseRef, updateDocumentById]);

  const moveLayerById = useCallback(
    (layerId: string, direction: 'up' | 'down') => {
      pushActiveStackChange((stack) => moveLayer(stack, layerId, direction));
    },
    [pushActiveStackChange],
  );

  const reorderLayerById = useCallback(
    (
      sourceLayerId: string,
      targetLayerId: string,
      position: 'above' | 'below',
    ) => {
      pushActiveStackChange((stack) =>
        reorderLayer(stack, sourceLayerId, targetLayerId, position),
      );
    },
    [pushActiveStackChange],
  );

  const mergeLayerDownById = useCallback(
    (layerId: string) => {
      pushActiveStackChange((stack) => mergeLayerDown(stack, layerId));
    },
    [pushActiveStackChange],
  );

  const flattenLayers = useCallback(() => {
    pushActiveStackChange(flattenVisibleLayers);
  }, [pushActiveStackChange]);

  return {
    selectActiveLayer,
    addNewLayer,
    duplicateLayerById,
    deleteLayerById,
    renameLayerById,
    toggleLayerVisibility,
    soloLayerById,
    toggleLayerAlphaLock,
    changeLayerBlendMode,
    previewLayerOpacity,
    commitLayerOpacity,
    moveLayerById,
    reorderLayerById,
    mergeLayerDownById,
    flattenLayers,
  };
}
