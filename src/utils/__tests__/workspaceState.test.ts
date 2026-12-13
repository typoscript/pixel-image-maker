import { describe, expect, it } from 'vitest';
import { createPixelBuffer, getPixel, setPixel } from '../../engine/pixelBuffer';
import {
  applyImportedBufferToStack,
  closeDocumentInWorkspace,
  createCanvasDocument,
  createInitialWorkspaceState,
  renameDocumentInWorkspace,
  reorderDocumentsInWorkspace,
  restoreWorkspaceState,
  stepActiveDocumentInWorkspace,
  stepDocumentZoom,
} from '../workspaceState';

describe('workspaceState', () => {
  it('reorders, cycles, renames, and safely closes workspace documents', () => {
    const initial = createInitialWorkspaceState();
    const doc2 = createCanvasDocument('doc-2', 'Canvas 2', 16, 16);
    const doc3 = createCanvasDocument('doc-3', 'Canvas 3', 32, 32);

    let state = {
      documents: [...initial.documents, doc2, doc3],
      activeDocumentId: 'doc-1',
      nextDocNumber: 4,
    };

    // Cycle next/prev with wrap-around
    state = stepActiveDocumentInWorkspace(state, 1);
    expect(state.activeDocumentId).toBe('doc-2');
    state = stepActiveDocumentInWorkspace(state, -1);
    expect(state.activeDocumentId).toBe('doc-1');
    state = stepActiveDocumentInWorkspace(state, -1);
    expect(state.activeDocumentId).toBe('doc-3');

    // Reorder doc-3 before doc-1
    state = reorderDocumentsInWorkspace(state, 'doc-3', 'doc-1', 'before');
    expect(state.documents.map((d) => d.id)).toEqual(['doc-3', 'doc-1', 'doc-2']);

    // Rename document
    state = renameDocumentInWorkspace(state, 'doc-3', 'Hero');
    expect(state.documents[0]?.name).toBe('Hero');

    // Closing active doc-3 falls back cleanly to doc-1
    state = closeDocumentInWorkspace(state, 'doc-3');
    expect(state.documents.map((d) => d.id)).toEqual(['doc-1', 'doc-2']);
    expect(state.activeDocumentId).toBe('doc-1');

    // Cannot close the last remaining document
    state = closeDocumentInWorkspace(state, 'doc-2');
    expect(closeDocumentInWorkspace(state, 'doc-1')).toBe(state);
  });

  it('restores workspace state, steps zoom bounds, and imports buffers onto stacks', () => {
    const doc5 = createCanvasDocument('doc-5', 'Saved', 16, 16);
    const restored = restoreWorkspaceState([doc5], 'missing-id');
    expect(restored?.activeDocumentId).toBe('doc-5');
    expect(restored?.nextDocNumber).toBe(6);

    const zoomedIn = stepDocumentZoom(doc5, 1);
    expect(zoomedIn.zoomIndex).toBe(doc5.zoomIndex + 1);

    const imported = setPixel(createPixelBuffer(24, 24), 2, 3, '#ff004d');
    const added = applyImportedBufferToStack(
      doc5.history.present,
      imported,
      'new-layer',
      'Sprite',
    );
    expect(added.width).toBe(24);
    expect(added.layers).toHaveLength(2);
    expect(getPixel(added.layers[1]!.buffer, 2, 3)).toBe('#ff004d');
  });
});
