import { describe, expect, it } from 'vitest';
import {
  canRedo,
  canUndo,
  createHistoryState,
  createLayerHistoryState,
  pushHistorySnapshot,
  pushLayerHistorySnapshot,
  redoHistory,
  redoLayerHistory,
  resetHistory,
  undoHistory,
  undoLayerHistory,
} from '../history';
import { addLayer, createLayerStack, updateActiveLayerBuffer } from '../layers';
import { createPixelBuffer, getPixel, setPixel } from '../pixelBuffer';

describe('history', () => {
  it('supports push, undo, redo, reset, and ignores identical snapshots for PixelBuffer', () => {
    const empty = createPixelBuffer(8, 8);
    let history = createHistoryState(empty);
    expect(canUndo(history)).toBe(false);
    expect(canRedo(history)).toBe(false);

    // Pushing an equal snapshot returns the exact same state reference.
    const same = pushHistorySnapshot(history, createPixelBuffer(8, 8));
    expect(same).toBe(history);

    const step1 = setPixel(empty, 0, 0, '#ff0000');
    const step2 = setPixel(step1, 1, 1, '#00ff00');
    history = pushHistorySnapshot(history, step1);
    history = pushHistorySnapshot(history, step2);
    expect(canUndo(history)).toBe(true);
    expect(canRedo(history)).toBe(false);

    history = undoHistory(history);
    expect(getPixel(history.present, 0, 0)).toBe('#ff0000');
    expect(getPixel(history.present, 1, 1)).toBeNull();
    expect(canRedo(history)).toBe(true);

    history = redoHistory(history);
    expect(getPixel(history.present, 1, 1)).toBe('#00ff00');
    expect(canRedo(history)).toBe(false);

    // Pushing after undo clears the redo future branch.
    history = undoHistory(history);
    const branch = setPixel(history.present, 2, 2, '#0000ff');
    history = pushHistorySnapshot(history, branch);
    expect(canRedo(history)).toBe(false);
    expect(getPixel(history.present, 2, 2)).toBe('#0000ff');

    const cleared = resetHistory(history);
    expect(canUndo(cleared)).toBe(false);
    expect(canRedo(cleared)).toBe(false);
    expect(getPixel(cleared.present, 2, 2)).toBe('#0000ff');
  });

  it('enforces maxEntries cap when pushing past history limit', () => {
    let buffer = createPixelBuffer(8, 8);
    let history = createHistoryState(buffer, 2);

    for (let x = 0; x < 5; x += 1) {
      buffer = setPixel(buffer, x, 0, '#111111');
      history = pushHistorySnapshot(history, buffer);
    }

    expect(history.past).toHaveLength(2);
    history = undoHistory(history);
    history = undoHistory(history);
    expect(canUndo(history)).toBe(false);
    // Oldest retained snapshot has pixels at x=0,1,2.
    expect(getPixel(history.present, 2, 0)).toBe('#111111');
    expect(getPixel(history.present, 3, 0)).toBeNull();
  });

  it('supports undo/redo for multi-layer LayerStack snapshots without mutating past entries', () => {
    const baseStack = createLayerStack(8, 8);
    let history = createLayerHistoryState(baseStack, 10);

    const withPaintedLayer = updateActiveLayerBuffer(
      baseStack,
      setPixel(baseStack.layers[0]!.buffer, 3, 3, '#abcdef'),
    );
    history = pushLayerHistorySnapshot(history, withPaintedLayer);

    const withTwoLayers = addLayer(withPaintedLayer, 'Layer 2');
    history = pushLayerHistorySnapshot(history, withTwoLayers);
    expect(history.present.layers).toHaveLength(2);

    history = undoLayerHistory(history);
    expect(history.present.layers).toHaveLength(1);
    expect(getPixel(history.present.layers[0]!.buffer, 3, 3)).toBe('#abcdef');

    history = redoLayerHistory(history);
    expect(history.present.layers).toHaveLength(2);
  });
});
