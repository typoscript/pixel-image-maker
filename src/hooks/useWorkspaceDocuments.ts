import { useCallback, useMemo, useRef, useState } from 'react';
import { DEFAULT_ZOOM_INDEX } from '../constants/editor';
import {
  pushLayerHistorySnapshot,
  redoLayerHistory,
  undoLayerHistory,
} from '../engine/history';
import {
  addLayer,
  areLayerStacksEqual,
  clearActiveLayer,
  cloneLayerStack,
  compositeLayers,
  cropLayerStack,
  deleteLayer,
  duplicateLayer,
  flattenVisibleLayers,
  getActiveLayer,
  mergeLayerDown,
  moveLayer,
  renameLayer,
  reorderLayer,
  resizeLayerStack,
  selectLayer,
  setLayerAlphaLock,
  setLayerOpacity,
  setLayerVisibility,
  soloLayerVisibility,
  updateActiveLayerBuffer,
} from '../engine/layers';
import type { CropRect } from '../engine/pixelBuffer';
import type {
  CanvasDocument,
  GridDimensions,
  ImportDestination,
  Layer,
  LayerStack,
  PixelBuffer,
  ResizeAnchor,
} from '../types';
import {
  applyImportedBufferToStack,
  closeDocumentInWorkspace,
  createCanvasDocument,
  createInitialWorkspaceState,
  duplicateDocumentInWorkspace,
  renameDocumentInWorkspace,
  reorderDocumentsInWorkspace,
  restoreWorkspaceState,
  stepActiveDocumentInWorkspace,
  stepDocumentZoom,
  stripFileExtension,
  updateDocumentInWorkspace,
} from '../utils/workspaceState';
import type { WorkspaceState } from '../utils/workspaceState';

export interface UseWorkspaceDocumentsResult {
  documents: readonly CanvasDocument[];
  activeDocument: CanvasDocument;
  activeStack: LayerStack;
  activeLayer: Layer;
  compositedBuffer: PixelBuffer;
  selectDocument: (documentId: string) => void;
  restoreWorkspace: (
    documents: CanvasDocument[],
    activeDocumentId: string,
  ) => void;
  prevDocument: () => void;
  nextDocument: () => void;
  createDocument: () => string;
  duplicateDocument: (
    documentId: string,
    committedActiveBuffer?: PixelBuffer,
  ) => string;
  closeDocument: (documentId: string) => void;
  renameDocument: (documentId: string, nextName: string) => void;
  reorderDocuments: (
    sourceDocumentId: string,
    targetDocumentId: string,
    position: 'before' | 'after',
  ) => void;
  commitActiveLayerBuffer: (nextBuffer: PixelBuffer) => void;
  commitLayerBufferForDocument: (documentId: string, nextBuffer: PixelBuffer) => void;
  importBuffer: (
    importedBuffer: PixelBuffer,
    destination: ImportDestination,
    sourceFilename: string,
  ) => string | null;
  undo: () => void;
  redo: () => void;
  clearLayer: () => void;
  changeDimensions: (dimensions: GridDimensions, anchor: ResizeAnchor) => void;
  cropToRect: (rect: CropRect, committedActiveBuffer?: PixelBuffer) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  zoomReset: () => void;
  zoomDocumentIn: (documentId: string) => void;
  zoomDocumentOut: (documentId: string) => void;
  selectActiveLayer: (layerId: string) => void;
  addNewLayer: () => void;
  duplicateLayerById: (layerId: string) => void;
  deleteLayerById: (layerId: string) => void;
  renameLayerById: (layerId: string, nextName: string) => void;
  toggleLayerVisibility: (layerId: string, visible: boolean) => void;
  soloLayerById: (layerId: string) => void;
  toggleLayerAlphaLock: (layerId: string, alphaLock: boolean) => void;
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
 * Manages multi-canvas documents, per-document layer stacks, atomic tab switching,
 * undo/redo history, zoom levels, and single-snapshot opacity slider commits.
 */
export function useWorkspaceDocuments(
  onDocumentContextChange?: () => void,
): UseWorkspaceDocumentsResult {
  const [workspace, setWorkspace] = useState<WorkspaceState>(
    createInitialWorkspaceState,
  );
  const nextDocNumberRef = useRef<number>(2);
  const opacityBaseRef = useRef<{ documentId: string; stack: LayerStack } | null>(null);

  const activeDocument = useMemo(() => {
    const match = workspace.documents.find(
      (doc) => doc.id === workspace.activeDocumentId,
    );
    const resolved = match ?? workspace.documents[0];
    if (!resolved) {
      throw new Error('Workspace must contain at least one canvas document.');
    }
    return resolved;
  }, [workspace.documents, workspace.activeDocumentId]);

  const activeStack = activeDocument.history.present;
  const activeLayer = useMemo(() => getActiveLayer(activeStack), [activeStack]);
  const compositedBuffer = useMemo(() => compositeLayers(activeStack), [activeStack]);

  const updateDocumentById = useCallback(
    (documentId: string, updater: (doc: CanvasDocument) => CanvasDocument) => {
      setWorkspace((prev) => updateDocumentInWorkspace(prev, documentId, updater));
    },
    [],
  );

  const updateActiveDocument = useCallback(
    (updater: (doc: CanvasDocument) => CanvasDocument) => {
      setWorkspace((prev) =>
        updateDocumentInWorkspace(prev, prev.activeDocumentId, updater),
      );
    },
    [],
  );

  const pushDocumentStackChange = useCallback(
    (
      documentId: string,
      transform: (stack: LayerStack) => LayerStack,
      resetZoom: boolean = false,
    ) => {
      opacityBaseRef.current = null;
      updateDocumentById(documentId, (doc) => ({
        ...doc,
        history: pushLayerHistorySnapshot(doc.history, transform(doc.history.present)),
        zoomIndex: resetZoom ? DEFAULT_ZOOM_INDEX : doc.zoomIndex,
      }));
    },
    [updateDocumentById],
  );

  const pushActiveStackChange = useCallback(
    (transform: (stack: LayerStack) => LayerStack, resetZoom: boolean = false) => {
      opacityBaseRef.current = null;
      updateActiveDocument((doc) => ({
        ...doc,
        history: pushLayerHistorySnapshot(doc.history, transform(doc.history.present)),
        zoomIndex: resetZoom ? DEFAULT_ZOOM_INDEX : doc.zoomIndex,
      }));
    },
    [updateActiveDocument],
  );

  // --- Document Tab Operations ---

  const selectDocument = useCallback(
    (documentId: string) => {
      opacityBaseRef.current = null;
      setWorkspace((prev) =>
        prev.activeDocumentId === documentId
          ? prev
          : { ...prev, activeDocumentId: documentId },
      );
      onDocumentContextChange?.();
    },
    [onDocumentContextChange],
  );

  const restoreWorkspace = useCallback(
    (documents: CanvasDocument[], activeDocumentId: string) => {
      const nextState = restoreWorkspaceState(documents, activeDocumentId);
      if (!nextState) {
        return;
      }
      opacityBaseRef.current = null;
      nextDocNumberRef.current = nextState.nextDocNumber;
      setWorkspace(nextState);
      onDocumentContextChange?.();
    },
    [onDocumentContextChange],
  );

  const prevDocument = useCallback(() => {
    opacityBaseRef.current = null;
    setWorkspace((prev) => stepActiveDocumentInWorkspace(prev, -1));
    onDocumentContextChange?.();
  }, [onDocumentContextChange]);

  const nextDocument = useCallback(() => {
    opacityBaseRef.current = null;
    setWorkspace((prev) => stepActiveDocumentInWorkspace(prev, 1));
    onDocumentContextChange?.();
  }, [onDocumentContextChange]);

  const createDocument = useCallback((): string => {
    opacityBaseRef.current = null;
    const nextNum = nextDocNumberRef.current;
    nextDocNumberRef.current = nextNum + 1;
    const newId = `doc-${nextNum}`;
    const newDoc = createCanvasDocument(newId, `Canvas ${nextNum}`, 16, 16);

    setWorkspace((prev) => ({
      documents: [...prev.documents, newDoc],
      activeDocumentId: newDoc.id,
      nextDocNumber: nextNum + 1,
    }));
    onDocumentContextChange?.();
    return newId;
  }, [onDocumentContextChange]);

  const duplicateDocument = useCallback(
    (documentId: string, committedActiveBuffer?: PixelBuffer): string => {
      opacityBaseRef.current = null;
      const nextNum = nextDocNumberRef.current;
      nextDocNumberRef.current = nextNum + 1;
      const newId = `doc-${nextNum}`;

      setWorkspace((prev) =>
        duplicateDocumentInWorkspace(
          prev,
          documentId,
          newId,
          nextNum + 1,
          committedActiveBuffer,
        ).state,
      );
      onDocumentContextChange?.();
      return newId;
    },
    [onDocumentContextChange],
  );

  const closeDocument = useCallback(
    (documentId: string) => {
      opacityBaseRef.current = null;
      setWorkspace((prev) => closeDocumentInWorkspace(prev, documentId));
      onDocumentContextChange?.();
    },
    [onDocumentContextChange],
  );

  const renameDocument = useCallback((documentId: string, nextName: string) => {
    setWorkspace((prev) => renameDocumentInWorkspace(prev, documentId, nextName));
  }, []);

  const reorderDocuments = useCallback(
    (
      sourceDocumentId: string,
      targetDocumentId: string,
      position: 'before' | 'after',
    ) => {
      setWorkspace((prev) =>
        reorderDocumentsInWorkspace(prev, sourceDocumentId, targetDocumentId, position),
      );
    },
    [],
  );

  // --- Drawing, Import, History, Size & Zoom ---

  const commitActiveLayerBuffer = useCallback(
    (nextBuffer: PixelBuffer) => {
      pushActiveStackChange((stack) => updateActiveLayerBuffer(stack, nextBuffer));
    },
    [pushActiveStackChange],
  );

  const commitLayerBufferForDocument = useCallback(
    (documentId: string, nextBuffer: PixelBuffer) => {
      pushDocumentStackChange(documentId, (stack) =>
        updateActiveLayerBuffer(stack, nextBuffer),
      );
    },
    [pushDocumentStackChange],
  );

  const importBuffer = useCallback(
    (
      importedBuffer: PixelBuffer,
      destination: ImportDestination,
      sourceFilename: string,
    ): string | null => {
      const baseName = stripFileExtension(sourceFilename);
      opacityBaseRef.current = null;

      if (destination === 'new-tab') {
        const nextNum = nextDocNumberRef.current;
        nextDocNumberRef.current = nextNum + 1;
        const newId = `doc-${nextNum}`;
        const newDoc = createCanvasDocument(
          newId,
          baseName,
          importedBuffer.width,
          importedBuffer.height,
          importedBuffer,
          baseName,
        );
        setWorkspace((prev) => ({
          documents: [...prev.documents, newDoc],
          activeDocumentId: newDoc.id,
          nextDocNumber: nextNum + 1,
        }));
        onDocumentContextChange?.();
        return newId;
      }

      pushActiveStackChange(
        (stack) =>
          applyImportedBufferToStack(stack, importedBuffer, destination, baseName),
        true,
      );
      onDocumentContextChange?.();
      return null;
    },
    [pushActiveStackChange, onDocumentContextChange],
  );

  const undo = useCallback(() => {
    opacityBaseRef.current = null;
    updateActiveDocument((doc) => ({
      ...doc,
      history: undoLayerHistory(doc.history),
    }));
  }, [updateActiveDocument]);

  const redo = useCallback(() => {
    opacityBaseRef.current = null;
    updateActiveDocument((doc) => ({
      ...doc,
      history: redoLayerHistory(doc.history),
    }));
  }, [updateActiveDocument]);

  const clearLayer = useCallback(() => {
    pushActiveStackChange(clearActiveLayer);
  }, [pushActiveStackChange]);

  const changeDimensions = useCallback(
    (dimensions: GridDimensions, anchor: ResizeAnchor) => {
      pushActiveStackChange(
        (stack) => resizeLayerStack(stack, dimensions, anchor),
        true,
      );
      onDocumentContextChange?.();
    },
    [pushActiveStackChange, onDocumentContextChange],
  );

  const cropToRect = useCallback(
    (rect: CropRect, committedActiveBuffer?: PixelBuffer) => {
      pushActiveStackChange((stack) => {
        const prepared = committedActiveBuffer
          ? updateActiveLayerBuffer(stack, committedActiveBuffer)
          : stack;
        return cropLayerStack(prepared, rect);
      }, true);
      onDocumentContextChange?.();
    },
    [pushActiveStackChange, onDocumentContextChange],
  );

  const zoomIn = useCallback(
    () => updateActiveDocument((doc) => stepDocumentZoom(doc, 1)),
    [updateActiveDocument],
  );
  const zoomOut = useCallback(
    () => updateActiveDocument((doc) => stepDocumentZoom(doc, -1)),
    [updateActiveDocument],
  );
  const zoomReset = useCallback(() => {
    updateActiveDocument((doc) => ({ ...doc, zoomIndex: DEFAULT_ZOOM_INDEX }));
  }, [updateActiveDocument]);

  const zoomDocumentIn = useCallback(
    (documentId: string) =>
      updateDocumentById(documentId, (doc) => stepDocumentZoom(doc, 1)),
    [updateDocumentById],
  );
  const zoomDocumentOut = useCallback(
    (documentId: string) =>
      updateDocumentById(documentId, (doc) => stepDocumentZoom(doc, -1)),
    [updateDocumentById],
  );

  // --- Layer Operations ---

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
    [updateActiveDocument],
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

  // Live opacity preview without spamming undo history during slider drag.
  const previewLayerOpacity = useCallback((layerId: string, opacity: number) => {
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
  }, []);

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
  }, [updateDocumentById]);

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
    documents: workspace.documents,
    activeDocument,
    activeStack,
    activeLayer,
    compositedBuffer,
    selectDocument,
    restoreWorkspace,
    prevDocument,
    nextDocument,
    createDocument,
    duplicateDocument,
    closeDocument,
    renameDocument,
    reorderDocuments,
    commitActiveLayerBuffer,
    commitLayerBufferForDocument,
    importBuffer,
    undo,
    redo,
    clearLayer,
    changeDimensions,
    cropToRect,
    zoomIn,
    zoomOut,
    zoomReset,
    zoomDocumentIn,
    zoomDocumentOut,
    selectActiveLayer,
    addNewLayer,
    duplicateLayerById,
    deleteLayerById,
    renameLayerById,
    toggleLayerVisibility,
    soloLayerById,
    toggleLayerAlphaLock,
    previewLayerOpacity,
    commitLayerOpacity,
    moveLayerById,
    reorderLayerById,
    mergeLayerDownById,
    flattenLayers,
  };
}
