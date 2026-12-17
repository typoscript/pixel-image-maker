import { describe, expect, it } from 'vitest';
import { createLayerHistoryState } from '../../engine/history';
import {
  addLayer,
  createLayerStack,
  setLayerAlphaLock,
  setLayerBlendMode,
  updateActiveLayerBuffer,
} from '../../engine/layers';
import { createPixelBuffer, getPixel, setPixel } from '../../engine/pixelBuffer';
import type { CanvasDocument } from '../../types';
import {
  parseProjectJson,
  serializeWorkspaceToProject,
} from '../projectStorage';
import { createInitialSplitLayout } from '../splitLayout';

describe('projectStorage', () => {
  it('round-trips workspace documents, layers, pixels, and split layout losslessly', () => {
    let stack1 = createLayerStack(16, 16);
    stack1 = updateActiveLayerBuffer(
      stack1,
      setPixel(createPixelBuffer(16, 16), 3, 4, '#ff5500'),
    );
    stack1 = addLayer(stack1, 'Highlights');
    stack1 = setLayerAlphaLock(stack1, stack1.activeLayerId, true);
    stack1 = setLayerBlendMode(stack1, stack1.activeLayerId, 'add');
    stack1 = updateActiveLayerBuffer(
      stack1,
      setPixel(createPixelBuffer(16, 16), 5, 6, '#ffffff'),
    );

    const doc1: CanvasDocument = {
      id: 'doc-1',
      name: 'Hero Sprite',
      history: createLayerHistoryState(stack1),
      zoomIndex: 4,
      frameDurationMs: 240,
    };
    const doc2: CanvasDocument = {
      id: 'doc-2',
      name: 'Tile',
      history: createLayerHistoryState(createLayerStack(8, 8)),
      zoomIndex: 2,
    };
    const splitLayout = createInitialSplitLayout('doc-1', 'doc-2', 'right');

    const serialized = serializeWorkspaceToProject([doc1, doc2], 'doc-1', splitLayout);
    const parsed = parseProjectJson(JSON.stringify(serialized));

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.data.activeDocumentId).toBe('doc-1');
    expect(parsed.data.documents).toHaveLength(2);
    expect(parsed.data.documents[0]?.name).toBe('Hero Sprite');
    expect(parsed.data.documents[0]?.frameDurationMs).toBe(240);
    expect(parsed.data.documents[1]?.frameDurationMs).toBeUndefined();
    expect(parsed.data.documents[0]?.history.present.layers).toHaveLength(2);
    expect(
      getPixel(parsed.data.documents[0]!.history.present.layers[0]!.buffer, 3, 4),
    ).toBe('#ff5500');
    expect(
      getPixel(parsed.data.documents[0]!.history.present.layers[1]!.buffer, 5, 6),
    ).toBe('#ffffff');
    expect(parsed.data.documents[0]!.history.present.layers[0]!.alphaLock).toBe(false);
    expect(parsed.data.documents[0]!.history.present.layers[1]!.alphaLock).toBe(true);
    expect(parsed.data.documents[0]!.history.present.layers[0]!.blendMode).toBe('normal');
    expect(parsed.data.documents[0]!.history.present.layers[1]!.blendMode).toBe('add');
    expect(parsed.data.splitLayout).not.toBeNull();

    // Legacy project files without `blendMode` default cleanly to `'normal'`.
    const legacySerialized = JSON.parse(JSON.stringify(serialized));
    delete legacySerialized.documents[0].layers[1].blendMode;
    const legacyParsed = parseProjectJson(JSON.stringify(legacySerialized));
    expect(legacyParsed.ok).toBe(true);
    if (legacyParsed.ok) {
      expect(
        legacyParsed.data.documents[0]!.history.present.layers[1]!.blendMode,
      ).toBe('normal');
    }
  });

  it('rejects malformed JSON and invalid project files safely', () => {
    expect(parseProjectJson('{not valid json').ok).toBe(false);
    expect(parseProjectJson(JSON.stringify({ format: 'wrong' })).ok).toBe(false);
    expect(
      parseProjectJson(
        JSON.stringify({
          format: 'pixel-image-maker-project',
          version: 1,
          documents: [],
        }),
      ).ok,
    ).toBe(false);
  });
});
