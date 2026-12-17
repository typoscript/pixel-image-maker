import { describe, expect, it } from 'vitest';
import {
  addLayer,
  compositeLayers,
  createLayerStack,
  cropLayerStack,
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

  it('crops all layers in a stack to a bounding rectangle and enforces minimum 8x8 dimensions', () => {
    let stack = createLayerStack(16, 16, 'Base');
    stack = updateActiveLayerBuffer(
      stack,
      setPixel(createPixelBuffer(16, 16), 4, 5, '#ff0000'),
    );
    stack = addLayer(stack, 'Overlay');
    stack = updateActiveLayerBuffer(
      stack,
      setPixel(createPixelBuffer(16, 16), 6, 7, '#00ff00'),
    );

    const cropped = cropLayerStack(stack, { x: 4, y: 5, width: 10, height: 9 });
    expect(cropped.width).toBe(10);
    expect(cropped.height).toBe(9);
    expect(getPixel(cropped.layers[0]!.buffer, 0, 0)).toBe('#ff0000');
    expect(getPixel(cropped.layers[1]!.buffer, 2, 2)).toBe('#00ff00');

    // Cropping a 4x4 region pads up to MIN_GRID_SIZE (8x8) with transparency while keeping (0,0) aligned.
    const smallCrop = cropLayerStack(stack, { x: 4, y: 5, width: 4, height: 4 });
    expect(smallCrop.width).toBe(8);
    expect(smallCrop.height).toBe(8);
    expect(getPixel(smallCrop.layers[0]!.buffer, 0, 0)).toBe('#ff0000');
    expect(getPixel(smallCrop.layers[1]!.buffer, 2, 2)).toBe('#00ff00');
    expect(getPixel(smallCrop.layers[0]!.buffer, 7, 7)).toBeNull();
  });
});
