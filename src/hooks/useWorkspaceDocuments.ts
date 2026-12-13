import { useCallback, useMemo, useRef, useState } from 'react';
import { DEFAULT_ZOOM_INDEX, ZOOM_STEPS } from '../constants/editor';
import {
  createLayerHistoryState,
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
  createLayerStack,
  deleteLayer,
  duplicateLayer,
  getActiveLayer,
  mergeLayerDown,
  moveLayer,
  renameLayer,
  resizeLayerStack,
  selectLayer,
  setLayerAlphaLock,
  setLayerOpacity,
  setLayerVisibility,
  updateActiveLayerBuffer,
} from '../engine/layers';
import type {
  CanvasDocument,
  GridDimensions,
  ImportDestination,
  Layer,
  LayerStack,
  PixelBuffer,
  ResizeAnchor,
} from '../types';

interface WorkspaceState {
  documents: CanvasDocument[];
  activeDocumentId: string;
  nextDocNumber: number;
}

function stripFileExtension(filename: string): string {
  return filename.replace(/\.[^.]+$/, '').trim() || 'Imported';
}

function createCanvasDocument(
  id: string,
  name: string,
  width: number = 16,
  height: number = 16,
  initialBuffer?: PixelBuffer,
  initialLayerName: string = 'Layer 1',
): CanvasDocument {
  const stack = createLayerStack(width, height, initialLayerName, initialBuffer);
  return {
    id,
    name,
    history: createLayerHistoryState(stack),
    zoomIndex: DEFAULT_ZOOM_INDEX,
  };
}

function createInitialWorkspace(): WorkspaceState {
  return {
    documents: [createCanvasDocument('doc-1', 'Canvas 1', 16, 16)],
    activeDocumentId: 'doc-1',
    nextDocNumber: 2,
  };
}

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
  toggleLayerAlphaLock: (layerId: string, alphaLock: boolean) => void;
  previewLayerOpacity: (layerId: string, opacity: number) => void;
  commitLayerOpacity: () => void;
  moveLayerById: (layerId: string, direction: 'up' | 'down') => void;
  mergeLayerDownById: (layerId: string) => void;
}

/**
 * Manages multi-canvas documents, per-document layer stacks, atomic tab switching,
 * undo/redo history, zoom levels, and single-snapshot opacity slider commits.
 */
export function useWorkspaceDocuments(
  onDocumentContextChange?: () => void,
): UseWorkspaceDocumentsResult {
  const [workspace, setWorkspace] = useState<WorkspaceState>(createInitialWorkspace);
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
      setWorkspace((prev) => ({
        ...prev,
        documents: prev.documents.map((doc) =>
          doc.id === documentId ? updater(doc) : doc,
        ),
      }));
    },
    [],
  );

  const updateActiveDocument = useCallback(
    (updater: (doc: CanvasDocument) => CanvasDocument) => {
      setWorkspace((prev) => ({
        ...prev,
        documents: prev.documents.map((doc) =>
          doc.id === prev.activeDocumentId ? updater(doc) : doc,
        ),
      }));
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
      updateDocumentById(documentId, (doc) => {
        const nextStack = transform(doc.history.present);
        return {
          ...doc,
          history: pushLayerHistorySnapshot(doc.history, nextStack),
          zoomIndex: resetZoom ? DEFAULT_ZOOM_INDEX : doc.zoomIndex,
        };
      });
    },
    [updateDocumentById],
  );

  const pushActiveStackChange = useCallback(
    (transform: (stack: LayerStack) => LayerStack, resetZoom: boolean = false) => {
      opacityBaseRef.current = null;
      updateActiveDocument((doc) => {
        const nextStack = transform(doc.history.present);
        return {
          ...doc,
          history: pushLayerHistorySnapshot(doc.history, nextStack),
          zoomIndex: resetZoom ? DEFAULT_ZOOM_INDEX : doc.zoomIndex,
        };
      });
    },
    [updateActiveDocument],
  );

  // --- Document Tab Operations (strictly atomic single-setState updates) ---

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
      if (documents.length === 0) {
        return;
      }
      opacityBaseRef.current = null;

      let maxNum = documents.length;
      for (const doc of documents) {
        const match = /^doc-(\d+)$/.exec(doc.id);
        if (match?.[1]) {
          maxNum = Math.max(maxNum, Number(match[1]));
        }
      }
      const nextNum = maxNum + 1;
      nextDocNumberRef.current = nextNum;

      const resolvedActiveId = documents.some((doc) => doc.id === activeDocumentId)
        ? activeDocumentId
        : documents[0]!.id;

      setWorkspace({
        documents,
        activeDocumentId: resolvedActiveId,
        nextDocNumber: nextNum,
      });
      onDocumentContextChange?.();
    },
    [onDocumentContextChange],
  );

  const stepDocument = useCallback(
    (delta: -1 | 1) => {
      opacityBaseRef.current = null;
      setWorkspace((prev) => {
        if (prev.documents.length <= 1) {
          return prev;
        }
        const currentIndex = prev.documents.findIndex(
          (doc) => doc.id === prev.activeDocumentId,
        );
        const baseIndex = currentIndex >= 0 ? currentIndex : 0;
        const nextIndex =
          (baseIndex + delta + prev.documents.length) % prev.documents.length;
        const nextDoc = prev.documents[nextIndex];
        if (!nextDoc || nextDoc.id === prev.activeDocumentId) {
          return prev;
        }
        return {
          ...prev,
          activeDocumentId: nextDoc.id,
        };
      });
      onDocumentContextChange?.();
    },
    [onDocumentContextChange],
  );

  const prevDocument = useCallback(() => stepDocument(-1), [stepDocument]);
  const nextDocument = useCallback(() => stepDocument(1), [stepDocument]);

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

  const closeDocument = useCallback(
    (documentId: string) => {
      opacityBaseRef.current = null;
      setWorkspace((prev) => {
        if (prev.documents.length <= 1) {
          return prev;
        }
        const index = prev.documents.findIndex((doc) => doc.id === documentId);
        if (index < 0) {
          return prev;
        }
        const nextDocs = prev.documents.filter((doc) => doc.id !== documentId);
        let nextActiveId = prev.activeDocumentId;
        if (prev.activeDocumentId === documentId) {
          const fallbackIndex = Math.min(index, nextDocs.length - 1);
          nextActiveId = nextDocs[fallbackIndex]?.id ?? nextDocs[0]?.id ?? nextActiveId;
        }
        return {
          ...prev,
          documents: nextDocs,
          activeDocumentId: nextActiveId,
        };
      });
      onDocumentContextChange?.();
    },
    [onDocumentContextChange],
  );

  const renameDocument = useCallback((documentId: string, nextName: string) => {
    const trimmed = nextName.trim();
    if (!trimmed) {
      return;
    }
    setWorkspace((prev) => ({
      ...prev,
      documents: prev.documents.map((doc) =>
        doc.id === documentId ? { ...doc, name: trimmed } : doc,
      ),
    }));
  }, []);

  const reorderDocuments = useCallback(
    (
      sourceDocumentId: string,
      targetDocumentId: string,
      position: 'before' | 'after',
    ) => {
      if (sourceDocumentId === targetDocumentId) {
        return;
      }

      setWorkspace((prev) => {
        const sourceIndex = prev.documents.findIndex(
          (doc) => doc.id === sourceDocumentId,
        );
        const targetIndex = prev.documents.findIndex(
          (doc) => doc.id === targetDocumentId,
        );
        if (sourceIndex < 0 || targetIndex < 0) {
          return prev;
        }

        const movingDoc = prev.documents[sourceIndex];
        if (!movingDoc) {
          return prev;
        }

        const remaining = prev.documents.filter((_, index) => index !== sourceIndex);
        const adjustedTargetIndex =
          sourceIndex < targetIndex ? targetIndex - 1 : targetIndex;
        const insertIndex =
          position === 'after' ? adjustedTargetIndex + 1 : adjustedTargetIndex;

        if (insertIndex === sourceIndex) {
          return prev;
        }

        const nextDocuments = [
          ...remaining.slice(0, insertIndex),
          movingDoc,
          ...remaining.slice(insertIndex),
        ];

        return {
          ...prev,
          documents: nextDocuments,
        };
      });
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

      pushActiveStackChange((stack) => {
        const resizedStack =
          stack.width === importedBuffer.width && stack.height === importedBuffer.height
            ? stack
            : resizeLayerStack(stack, {
                width: importedBuffer.width,
                height: importedBuffer.height,
              });

        if (destination === 'replace-layer') {
          return updateActiveLayerBuffer(resizedStack, importedBuffer);
        }

        return addLayer(resizedStack, baseName, importedBuffer);
      }, true);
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

  const stepDocumentZoom = useCallback(
    (documentId: string | null, delta: -1 | 1) => {
      const applyZoom = (doc: CanvasDocument): CanvasDocument => ({
        ...doc,
        zoomIndex: Math.max(
          0,
          Math.min(ZOOM_STEPS.length - 1, doc.zoomIndex + delta),
        ),
      });
      if (documentId === null) {
        updateActiveDocument(applyZoom);
      } else {
        updateDocumentById(documentId, applyZoom);
      }
    },
    [updateActiveDocument, updateDocumentById],
  );

  const zoomIn = useCallback(() => stepDocumentZoom(null, 1), [stepDocumentZoom]);
  const zoomOut = useCallback(() => stepDocumentZoom(null, -1), [stepDocumentZoom]);

  const zoomReset = useCallback(() => {
    updateActiveDocument((doc) => ({
      ...doc,
      zoomIndex: DEFAULT_ZOOM_INDEX,
    }));
  }, [updateActiveDocument]);

  const zoomDocumentIn = useCallback(
    (documentId: string) => stepDocumentZoom(documentId, 1),
    [stepDocumentZoom],
  );

  const zoomDocumentOut = useCallback(
    (documentId: string) => stepDocumentZoom(documentId, -1),
    [stepDocumentZoom],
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

  const toggleLayerAlphaLock = useCallback(
    (layerId: string, alphaLock: boolean) => {
      pushActiveStackChange((stack) => setLayerAlphaLock(stack, layerId, alphaLock));
    },
    [pushActiveStackChange],
  );

  // Live opacity preview without spamming undo history during slider drag.
  const previewLayerOpacity = useCallback(
    (layerId: string, opacity: number) => {
      setWorkspace((prev) => {
        const currentDoc = prev.documents.find(
          (doc) => doc.id === prev.activeDocumentId,
        );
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

        const nextPresent = setLayerOpacity(
          currentDoc.history.present,
          layerId,
          opacity,
        );
        if (nextPresent === currentDoc.history.present) {
          return prev;
        }

        return {
          ...prev,
          documents: prev.documents.map((doc) =>
            doc.id === currentDoc.id
              ? {
                  ...doc,
                  history: {
                    ...doc.history,
                    present: nextPresent,
                  },
                }
              : doc,
          ),
        };
      });
    },
    [],
  );

  // Commits the completed opacity slider drag as a single atomic Undo snapshot.
  const commitLayerOpacity = useCallback(() => {
    const baseEntry = opacityBaseRef.current;
    opacityBaseRef.current = null;
    if (!baseEntry) {
      return;
    }

    setWorkspace((prev) => {
      if (prev.activeDocumentId !== baseEntry.documentId) {
        return prev;
      }

      return {
        ...prev,
        documents: prev.documents.map((doc) => {
          if (doc.id !== baseEntry.documentId) {
            return doc;
          }
          const finalStack = doc.history.present;
          if (areLayerStacksEqual(baseEntry.stack, finalStack)) {
            return doc;
          }
          const baseHistory = {
            ...doc.history,
            present: baseEntry.stack,
          };
          return {
            ...doc,
            history: pushLayerHistorySnapshot(baseHistory, finalStack),
          };
        }),
      };
    });
  }, []);

  const moveLayerById = useCallback(
    (layerId: string, direction: 'up' | 'down') => {
      pushActiveStackChange((stack) => moveLayer(stack, layerId, direction));
    },
    [pushActiveStackChange],
  );

  const mergeLayerDownById = useCallback(
    (layerId: string) => {
      pushActiveStackChange((stack) => mergeLayerDown(stack, layerId));
    },
    [pushActiveStackChange],
  );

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
    toggleLayerAlphaLock,
    previewLayerOpacity,
    commitLayerOpacity,
    moveLayerById,
    mergeLayerDownById,
  };
}
