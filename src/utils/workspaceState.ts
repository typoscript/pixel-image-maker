/**
 * Pure TypeScript workspace state transition helpers for multi-canvas documents.
 * Keep this module framework-agnostic (zero React dependencies) so all document
 * lifecycle transitions are atomic and directly unit-testable.
 */

import { DEFAULT_ZOOM_INDEX, ZOOM_STEPS } from '../constants/editor';
import { clampFrameDurationMs } from '../engine/gifExporter';
import { createLayerHistoryState } from '../engine/history';
import {
  addLayer,
  cloneLayerStack,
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
  frameDurationMs?: number,
): CanvasDocument {
  const stack = createLayerStack(width, height, initialLayerName, initialBuffer);
  return {
    id,
    name,
    history: createLayerHistoryState(stack),
    zoomIndex: DEFAULT_ZOOM_INDEX,
    ...(frameDurationMs !== undefined
      ? { frameDurationMs: clampFrameDurationMs(frameDurationMs) }
      : {}),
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

export function buildDuplicateDocumentName(
  sourceName: string,
  existingNames: ReadonlySet<string>,
): string {
  const trimmed = sourceName.trim() || 'Canvas';

  // If the tab ends with a trailing number (e.g. "Canvas 1", "Frame 2"), increment it.
  const numberMatch = /^(.*?\s)(\d+)$/.exec(trimmed);
  if (numberMatch?.[1] && numberMatch[2]) {
    const prefix = numberMatch[1];
    let num = Number(numberMatch[2]) + 1;
    while (existingNames.has(`${prefix}${num}`)) {
      num += 1;
    }
    return `${prefix}${num}`;
  }

  // Otherwise append "Copy" (or "Copy 2", "Copy 3", ...).
  const baseCopy = trimmed.replace(/\s+Copy(?:\s+\d+)?$/i, '');
  let candidate = `${baseCopy} Copy`;
  let suffix = 2;
  while (existingNames.has(candidate)) {
    candidate = `${baseCopy} Copy ${suffix}`;
    suffix += 1;
  }
  return candidate;
}

/**
 * Deep-clones an existing canvas document (all layers, dimensions, opacity, alphaLock,
 * and zoom level), inserting the duplicate immediately after the source tab and activating it.
 */
export function duplicateDocumentInWorkspace(
  state: WorkspaceState,
  sourceDocumentId: string,
  newDocumentId: string,
  nextDocNumber: number,
  committedSourceActiveBuffer?: PixelBuffer,
): { state: WorkspaceState; createdDocumentId: string | null } {
  const sourceIndex = state.documents.findIndex(
    (doc) => doc.id === sourceDocumentId,
  );
  if (sourceIndex < 0) {
    return { state, createdDocumentId: null };
  }

  const sourceDoc = state.documents[sourceIndex];
  if (!sourceDoc) {
    return { state, createdDocumentId: null };
  }

  const baseStack = committedSourceActiveBuffer
    ? updateActiveLayerBuffer(
        sourceDoc.history.present,
        committedSourceActiveBuffer,
      )
    : sourceDoc.history.present;
  const clonedStack = cloneLayerStack(baseStack);

  const existingNames = new Set(state.documents.map((doc) => doc.name));
  const duplicateName = buildDuplicateDocumentName(sourceDoc.name, existingNames);

  const duplicatedDoc: CanvasDocument = {
    id: newDocumentId,
    name: duplicateName,
    history: createLayerHistoryState(clonedStack),
    zoomIndex: sourceDoc.zoomIndex,
    ...(sourceDoc.frameDurationMs !== undefined
      ? { frameDurationMs: sourceDoc.frameDurationMs }
      : {}),
  };

  const nextDocuments = [
    ...state.documents.slice(0, sourceIndex + 1),
    duplicatedDoc,
    ...state.documents.slice(sourceIndex + 1),
  ];

  return {
    state: {
      documents: nextDocuments,
      activeDocumentId: duplicatedDoc.id,
      nextDocNumber,
    },
    createdDocumentId: duplicatedDoc.id,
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

/**
 * Sets or clears (`undefined`) a custom per-frame animation duration (in ms) on a document tab.
 */
export function setDocumentFrameDurationInWorkspace(
  state: WorkspaceState,
  documentId: string,
  durationMs: number | undefined,
): WorkspaceState {
  const normalized =
    durationMs !== undefined ? clampFrameDurationMs(durationMs) : undefined;
  return updateDocumentInWorkspace(state, documentId, (doc) => {
    if (doc.frameDurationMs === normalized) {
      return doc;
    }
    if (normalized === undefined) {
      const nextDoc: CanvasDocument = {
        id: doc.id,
        name: doc.name,
        history: doc.history,
        zoomIndex: doc.zoomIndex,
      };
      return nextDoc;
    }
    return {
      ...doc,
      frameDurationMs: normalized,
    };
  });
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

/**
 * Appends an ordered list of imported frame `PixelBuffer`s (from a Sprite Sheet or Animated GIF)
 * as sequential canvas tabs (`"<baseName> 1"`, `"<baseName> 2"`, ...) and activates the first frame.
 */
export function appendImportedFrameTabsInWorkspace(
  state: WorkspaceState,
  frames: readonly PixelBuffer[],
  sourceFilename: string,
  startingDocNumber: number,
  frameDurationsMs?: readonly (number | undefined)[],
): { state: WorkspaceState; firstCreatedId: string | null; nextDocNumber: number } {
  if (frames.length === 0) {
    return { state, firstCreatedId: null, nextDocNumber: startingDocNumber };
  }

  const baseName = stripFileExtension(sourceFilename);
  const existingNames = new Set(state.documents.map((doc) => doc.name));
  const createdDocs: CanvasDocument[] = [];
  let docNum = startingDocNumber;

  for (let i = 0; i < frames.length; i += 1) {
    const buffer = frames[i];
    if (!buffer) {
      continue;
    }

    let suffix = i + 1;
    let tabName = `${baseName} ${suffix}`;
    while (existingNames.has(tabName)) {
      suffix += 1;
      tabName = `${baseName} ${suffix}`;
    }
    existingNames.add(tabName);

    const id = `doc-${docNum}`;
    docNum += 1;

    createdDocs.push(
      createCanvasDocument(
        id,
        tabName,
        buffer.width,
        buffer.height,
        buffer,
        'Layer 1',
        frameDurationsMs?.[i],
      ),
    );
  }

  if (createdDocs.length === 0) {
    return { state, firstCreatedId: null, nextDocNumber: docNum };
  }

  const firstCreatedId = createdDocs[0]!.id;
  return {
    state: {
      documents: [...state.documents, ...createdDocs],
      activeDocumentId: firstCreatedId,
      nextDocNumber: docNum,
    },
    firstCreatedId,
    nextDocNumber: docNum,
  };
}
