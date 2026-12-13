/**
 * Pure TypeScript workspace state transition helpers for multi-canvas documents.
 * Keep this module framework-agnostic (zero React dependencies) so all document
 * lifecycle transitions are atomic and directly unit-testable.
 */

import { DEFAULT_ZOOM_INDEX, ZOOM_STEPS } from '../constants/editor';
import { createLayerHistoryState } from '../engine/history';
import {
  addLayer,
  createLayerStack,
  resizeLayerStack,
  updateActiveLayerBuffer,
} from '../engine/layers';
import type {
  CanvasDocument,
  ImportDestination,
  LayerStack,
  PixelBuffer,
} from '../types';

export interface WorkspaceState {
  documents: CanvasDocument[];
  activeDocumentId: string;
  nextDocNumber: number;
}

export function stripFileExtension(filename: string): string {
  return filename.replace(/\.[^.]+$/, '').trim() || 'Imported';
}

export function createCanvasDocument(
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

export function createInitialWorkspaceState(): WorkspaceState {
  return {
    documents: [createCanvasDocument('doc-1', 'Canvas 1', 16, 16)],
    activeDocumentId: 'doc-1',
    nextDocNumber: 2,
  };
}

export function computeNextDocumentNumber(documents: readonly CanvasDocument[]): number {
  let maxNum = documents.length;
  for (const doc of documents) {
    const match = /^doc-(\d+)$/.exec(doc.id);
    if (match?.[1]) {
      maxNum = Math.max(maxNum, Number(match[1]));
    }
  }
  return maxNum + 1;
}

export function restoreWorkspaceState(
  documents: CanvasDocument[],
  activeDocumentId: string,
): WorkspaceState | null {
  if (documents.length === 0) {
    return null;
  }
  const nextDocNumber = computeNextDocumentNumber(documents);
  const resolvedActiveId = documents.some((doc) => doc.id === activeDocumentId)
    ? activeDocumentId
    : documents[0]!.id;

  return {
    documents,
    activeDocumentId: resolvedActiveId,
    nextDocNumber,
  };
}

export function updateDocumentInWorkspace(
  state: WorkspaceState,
  documentId: string,
  updater: (doc: CanvasDocument) => CanvasDocument,
): WorkspaceState {
  return {
    ...state,
    documents: state.documents.map((doc) =>
      doc.id === documentId ? updater(doc) : doc,
    ),
  };
}

export function stepActiveDocumentInWorkspace(
  state: WorkspaceState,
  delta: -1 | 1,
): WorkspaceState {
  if (state.documents.length <= 1) {
    return state;
  }
  const currentIndex = state.documents.findIndex(
    (doc) => doc.id === state.activeDocumentId,
  );
  const baseIndex = currentIndex >= 0 ? currentIndex : 0;
  const nextIndex =
    (baseIndex + delta + state.documents.length) % state.documents.length;
  const nextDoc = state.documents[nextIndex];
  if (!nextDoc || nextDoc.id === state.activeDocumentId) {
    return state;
  }
  return {
    ...state,
    activeDocumentId: nextDoc.id,
  };
}

export function closeDocumentInWorkspace(
  state: WorkspaceState,
  documentId: string,
): WorkspaceState {
  if (state.documents.length <= 1) {
    return state;
  }
  const index = state.documents.findIndex((doc) => doc.id === documentId);
  if (index < 0) {
    return state;
  }
  const nextDocs = state.documents.filter((doc) => doc.id !== documentId);
  let nextActiveId = state.activeDocumentId;
  if (state.activeDocumentId === documentId) {
    const fallbackIndex = Math.min(index, nextDocs.length - 1);
    nextActiveId = nextDocs[fallbackIndex]?.id ?? nextDocs[0]?.id ?? nextActiveId;
  }
  return {
    ...state,
    documents: nextDocs,
    activeDocumentId: nextActiveId,
  };
}

export function renameDocumentInWorkspace(
  state: WorkspaceState,
  documentId: string,
  nextName: string,
): WorkspaceState {
  const trimmed = nextName.trim();
  if (!trimmed) {
    return state;
  }
  return updateDocumentInWorkspace(state, documentId, (doc) =>
    doc.name === trimmed ? doc : { ...doc, name: trimmed },
  );
}

export function reorderDocumentsInWorkspace(
  state: WorkspaceState,
  sourceDocumentId: string,
  targetDocumentId: string,
  position: 'before' | 'after',
): WorkspaceState {
  if (sourceDocumentId === targetDocumentId) {
    return state;
  }

  const sourceIndex = state.documents.findIndex(
    (doc) => doc.id === sourceDocumentId,
  );
  const targetIndex = state.documents.findIndex(
    (doc) => doc.id === targetDocumentId,
  );
  if (sourceIndex < 0 || targetIndex < 0) {
    return state;
  }

  const movingDoc = state.documents[sourceIndex];
  if (!movingDoc) {
    return state;
  }

  const remaining = state.documents.filter((_, index) => index !== sourceIndex);
  const adjustedTargetIndex =
    sourceIndex < targetIndex ? targetIndex - 1 : targetIndex;
  const insertIndex =
    position === 'after' ? adjustedTargetIndex + 1 : adjustedTargetIndex;

  if (insertIndex === sourceIndex) {
    return state;
  }

  return {
    ...state,
    documents: [
      ...remaining.slice(0, insertIndex),
      movingDoc,
      ...remaining.slice(insertIndex),
    ],
  };
}

export function stepDocumentZoom(
  doc: CanvasDocument,
  delta: -1 | 1,
): CanvasDocument {
  const nextZoomIndex = Math.max(
    0,
    Math.min(ZOOM_STEPS.length - 1, doc.zoomIndex + delta),
  );
  return nextZoomIndex === doc.zoomIndex
    ? doc
    : { ...doc, zoomIndex: nextZoomIndex };
}

export function applyImportedBufferToStack(
  stack: LayerStack,
  importedBuffer: PixelBuffer,
  destination: Exclude<ImportDestination, 'new-tab'>,
  layerName: string,
): LayerStack {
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

  return addLayer(resizedStack, layerName, importedBuffer);
}
