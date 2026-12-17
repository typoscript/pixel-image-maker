import { describe, expect, it } from 'vitest';
import {
  addLayer,
  areLayerStacksEqual,
  blendChannelValue,
  compositeLayerListWithAlpha,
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
  setLayerBlendMode,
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

  it('composites W3C separable blend modes (multiply, screen, overlay, add) with opacity and preserves blendMode metadata', () => {
    // Channel-level W3C formulas
    expect(blendChannelValue(128, 200, 'normal')).toBe(200);
    expect(Math.round(blendChannelValue(200, 128, 'multiply'))).toBe(100);
    expect(Math.round(blendChannelValue(128, 128, 'screen'))).toBe(192);
    expect(Math.round(blendChannelValue(64, 128, 'overlay'))).toBe(64);
    expect(Math.round(blendChannelValue(192, 128, 'overlay'))).toBe(192);
    expect(blendChannelValue(200, 100, 'add')).toBe(255);

    let stack = createLayerStack(8, 8, 'Base');
    let baseBuf = createPixelBuffer(8, 8);
    baseBuf = setPixel(baseBuf, 0, 0, '#c86432'); // (200, 100, 50)
    baseBuf = setPixel(baseBuf, 1, 0, '#404040'); // (64, 64, 64) - dark branch for overlay
    baseBuf = setPixel(baseBuf, 2, 0, '#c0c0c0'); // (192, 192, 192) - light branch for overlay
    stack = updateActiveLayerBuffer(stack, baseBuf);

    stack = addLayer(stack, 'Effect');
    const effectId = stack.activeLayerId;
    let effectBuf = createPixelBuffer(8, 8);
    effectBuf = setPixel(effectBuf, 0, 0, '#808080'); // (128, 128, 128)
    effectBuf = setPixel(effectBuf, 1, 0, '#808080');
    effectBuf = setPixel(effectBuf, 2, 0, '#808080');
    effectBuf = setPixel(effectBuf, 3, 0, '#ff0000'); // over transparent backdrop
    stack = updateActiveLayerBuffer(stack, effectBuf);

    // Multiply at 100%: (200*128/255=100, 100*128/255=50, 50*128/255=25) -> #643219
    const multiplyStack = setLayerBlendMode(stack, effectId, 'multiply');
    expect(areLayerStacksEqual(stack, multiplyStack)).toBe(false);
    expect(getPixel(compositeLayers(multiplyStack), 0, 0)).toBe('#643219');

    // Screen at 100%: 255 - (255-b)*(255-s)/255 -> (228, 178, 153) => #e4b299
    const screenStack = setLayerBlendMode(stack, effectId, 'screen');
    expect(getPixel(compositeLayers(screenStack), 0, 0)).toBe('#e4b299');

    // Overlay at 100% with #808080 (approx mid-gray) preserves dark/light contrast cleanly
    const overlayStack = setLayerBlendMode(stack, effectId, 'overlay');
    expect(getPixel(compositeLayers(overlayStack), 1, 0)).toBe('#404040');
    expect(getPixel(compositeLayers(overlayStack), 2, 0)).toBe('#c0c0c0');

    // Add at 100%: min(255, b+s) -> (255, 228, 178) => #ffe4b2
    const addStack = setLayerBlendMode(stack, effectId, 'add');
    expect(getPixel(compositeLayers(addStack), 0, 0)).toBe('#ffe4b2');

    // Semi-transparent Add (50%) over opaque base blends halfway between base and Add result,
    // and retains 0.5 accumulated alpha over empty backdrop at (3, 0).
    const halfAddStack = setLayerOpacity(addStack, effectId, 0.5);
    const surface = compositeLayerListWithAlpha(
      halfAddStack.layers,
      halfAddStack.width,
      halfAddStack.height,
    );
    // (0, 0): 50% of (200,100,50) + 50% of (255,228,178) = (228, 164, 114) -> #e4a472
    expect(surface.pixels[0]).toBe('#e4a472');
    expect(surface.alphas[0]).toBeCloseTo(1, 5);
    // (3, 0): empty backdrop -> keeps source red with 0.5 alpha
    expect(surface.pixels[3]).toBe('#ff0000');
    expect(surface.alphas[3]).toBeCloseTo(0.5, 5);

    // Duplication preserves blendMode, mergeLayerDown bakes it into lower layer
    const duplicated = duplicateLayer(multiplyStack, effectId);
    expect(getActiveLayer(duplicated).blendMode).toBe('multiply');

    const merged = mergeLayerDown(multiplyStack, effectId);
    expect(merged.layers).toHaveLength(1);
    expect(getActiveLayer(merged).blendMode).toBe('normal');
    expect(getPixel(getActiveLayer(merged).buffer, 0, 0)).toBe('#643219');
  });
});
