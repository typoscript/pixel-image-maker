import { describe, expect, it } from 'vitest';
import {
  addLayer,
  compositeLayers,
  createLayerStack,
  deleteLayer,
  duplicateLayer,
  flattenVisibleLayers,
  getActiveLayer,
  mergeLayerDown,
  moveLayer,
  reorderLayer,
  setLayerAlphaLock,
  setLayerOpacity,
  setLayerVisibility,
  soloLayerVisibility,
  updateActiveLayerBuffer,
} from '../layers';
import { createPixelBuffer, getPixel, setPixel } from '../pixelBuffer';

describe('layers', () => {
  it('adds, duplicates, reorders, and protects deleting the last layer', () => {
    let stack = createLayerStack(8, 8);
    expect(stack.layers.length).toBe(1);

    // Cannot delete the only layer
    expect(deleteLayer(stack, stack.activeLayerId)).toBe(stack);

    stack = addLayer(stack, 'Details');
    expect(stack.layers.length).toBe(2);
    expect(getActiveLayer(stack).name).toBe('Details');

    const topId = stack.activeLayerId;
    stack = moveLayer(stack, topId, 'down');
    expect(stack.layers[0]?.id).toBe(topId);

    stack = duplicateLayer(stack, topId);
    expect(stack.layers.length).toBe(3);

    stack = deleteLayer(stack, stack.activeLayerId);
    expect(stack.layers.length).toBe(2);
  });

  it('composites visible layers with Porter-Duff alpha blending and merges down', () => {
    let stack = createLayerStack(8, 8);
    const bottomId = stack.activeLayerId;
    stack = updateActiveLayerBuffer(
      stack,
      setPixel(createPixelBuffer(8, 8), 0, 0, '#0000ff'),
    );

    stack = addLayer(stack, 'Top');
    const topId = stack.activeLayerId;
    stack = updateActiveLayerBuffer(
      stack,
      setPixel(createPixelBuffer(8, 8), 0, 0, '#ff0000'),
    );
    stack = setLayerOpacity(stack, topId, 0.5);

    const composited = compositeLayers(stack);
    // 50% red over 100% blue -> rgb(128, 0, 128) => #800080
    expect(getPixel(composited, 0, 0)).toBe('#800080');

    // Hiding top layer reveals pure blue underneath
    const hiddenTop = setLayerVisibility(stack, topId, false);
    expect(getPixel(compositeLayers(hiddenTop), 0, 0)).toBe('#0000ff');

    // Merging top down bakes the blended pixel into the bottom layer
    const merged = mergeLayerDown(stack, topId);
    expect(merged.layers.length).toBe(1);
    expect(merged.activeLayerId).toBe(bottomId);
    expect(getPixel(getActiveLayer(merged).buffer, 0, 0)).toBe('#800080');
  });

  it('toggles and preserves layer alphaLock across duplication', () => {
    let stack = createLayerStack(8, 8);
    const id = stack.activeLayerId;
    expect(getActiveLayer(stack).alphaLock).toBe(false);

    stack = setLayerAlphaLock(stack, id, true);
    expect(getActiveLayer(stack).alphaLock).toBe(true);

    const duplicated = duplicateLayer(stack, id);
    expect(getActiveLayer(duplicated).alphaLock).toBe(true);
  });

  it('reorders layers via drag-and-drop, solos visibility, and flattens visible layers', () => {
    let stack = createLayerStack(8, 8, 'Bottom');
    const bottomId = stack.activeLayerId;
    stack = updateActiveLayerBuffer(
      stack,
      setPixel(createPixelBuffer(8, 8), 0, 0, '#0000ff'),
    );

    stack = addLayer(stack, 'Middle');
    const middleId = stack.activeLayerId;
    stack = addLayer(stack, 'Top');
    const topId = stack.activeLayerId;
    stack = updateActiveLayerBuffer(
      stack,
      setPixel(createPixelBuffer(8, 8), 1, 1, '#ff0000'),
    );

    // Drag Bottom above Top -> [Middle, Top, Bottom]
    stack = reorderLayer(stack, bottomId, topId, 'above');
    expect(stack.layers.map((l) => l.id)).toEqual([middleId, topId, bottomId]);

    // Drag Bottom below Middle -> [Bottom, Middle, Top]
    stack = reorderLayer(stack, bottomId, middleId, 'below');
    expect(stack.layers.map((l) => l.id)).toEqual([bottomId, middleId, topId]);

    // No-op when already directly below Middle
    expect(reorderLayer(stack, bottomId, middleId, 'below')).toBe(stack);

    // Solo Top hides Bottom & Middle
    const soloed = soloLayerVisibility(stack, topId);
    expect(soloed.layers.map((l) => l.visible)).toEqual([false, false, true]);

    // Second Solo on Top restores all layers visible
    const restored = soloLayerVisibility(soloed, topId);
    expect(restored.layers.map((l) => l.visible)).toEqual([true, true, true]);

    // Flatten merges all visible layers into 1 composited layer
    const flattened = flattenVisibleLayers(restored);
    expect(flattened.layers).toHaveLength(1);
    expect(getPixel(getActiveLayer(flattened).buffer, 0, 0)).toBe('#0000ff');
    expect(getPixel(getActiveLayer(flattened).buffer, 1, 1)).toBe('#ff0000');
  });
});
