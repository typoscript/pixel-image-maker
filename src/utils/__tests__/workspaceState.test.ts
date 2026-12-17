import { describe, expect, it } from 'vitest';
import { createPixelBuffer, getPixel, setPixel } from '../../engine/pixelBuffer';
import {
  appendImportedFrameTabsInWorkspace,
  applyImportedBufferToStack,
  buildDuplicateDocumentName,
  closeDocumentInWorkspace,
  createCanvasDocument,
  createInitialWorkspaceState,
  duplicateDocumentInWorkspace,
  renameDocumentInWorkspace,
  reorderDocumentsInWorkspace,
  restoreWorkspaceState,
  setDocumentFrameDurationInWorkspace,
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

  it('duplicates a document right after the source tab with deep-cloned layers and smart naming', () => {
    const baseBuffer = setPixel(createPixelBuffer(16, 16), 3, 4, '#22c55e');
    const doc1 = createCanvasDocument('doc-1', 'Frame 1', 16, 16, baseBuffer, 'Body');
    const doc2 = createCanvasDocument('doc-2', 'Hero', 16, 16);

    const initial = {
      documents: [doc1, doc2],
      activeDocumentId: 'doc-1',
      nextDocNumber: 3,
    };

    const dup1 = duplicateDocumentInWorkspace(initial, 'doc-1', 'doc-3', 4);
    expect(dup1.createdDocumentId).toBe('doc-3');
    expect(dup1.state.activeDocumentId).toBe('doc-3');
    expect(dup1.state.documents.map((d) => d.id)).toEqual(['doc-1', 'doc-3', 'doc-2']);
    expect(dup1.state.documents[1]?.name).toBe('Frame 2');
    expect(getPixel(dup1.state.documents[1]!.history.present.layers[0]!.buffer, 3, 4)).toBe(
      '#22c55e',
    );

    // Mutating duplicated pixels must not affect the source document.
    dup1.state.documents[1]!.history.present.layers[0]!.buffer.pixels[0] = '#ff0000';
    expect(getPixel(doc1.history.present.layers[0]!.buffer, 0, 0)).toBeNull();

    // Non-numbered tab names get "Copy" and increment cleanly.
    const dupHero = duplicateDocumentInWorkspace(dup1.state, 'doc-2', 'doc-4', 5);
    expect(dupHero.state.documents[3]?.name).toBe('Hero Copy');
    expect(
      buildDuplicateDocumentName('Hero', new Set(['Hero', 'Hero Copy'])),
    ).toBe('Hero Copy 2');
  });

  it('appends imported animation frames as sequential uniquely named tabs', () => {
    const initial = createInitialWorkspaceState();
    const f1 = setPixel(createPixelBuffer(16, 16), 1, 1, '#ff0000');
    const f2 = setPixel(createPixelBuffer(16, 16), 2, 2, '#00ff00');

    const result = appendImportedFrameTabsInWorkspace(
      initial,
      [f1, f2],
      'walk_cycle.gif',
      2,
      [120, 340],
    );
    expect(result.firstCreatedId).toBe('doc-2');
    expect(result.nextDocNumber).toBe(4);
    expect(result.state.activeDocumentId).toBe('doc-2');
    expect(result.state.documents[1]?.frameDurationMs).toBe(120);
    expect(result.state.documents[2]?.frameDurationMs).toBe(340);

    // Updating and clearing per-frame duration
    const updated = setDocumentFrameDurationInWorkspace(result.state, 'doc-2', 500);
    expect(updated.documents[1]?.frameDurationMs).toBe(500);
    const cleared = setDocumentFrameDurationInWorkspace(updated, 'doc-2', undefined);
    expect(cleared.documents[1]?.frameDurationMs).toBeUndefined();
    expect(result.state.documents.map((doc) => doc.name)).toEqual([
      'Canvas 1',
      'walk_cycle 1',
      'walk_cycle 2',
    ]);
    expect(getPixel(result.state.documents[1]!.history.present.layers[0]!.buffer, 1, 1)).toBe(
      '#ff0000',
    );
    expect(getPixel(result.state.documents[2]!.history.present.layers[0]!.buffer, 2, 2)).toBe(
      '#00ff00',
    );
  });
});
