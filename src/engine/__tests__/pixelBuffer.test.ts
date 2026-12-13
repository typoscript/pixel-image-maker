import { describe, expect, it } from 'vitest';
import {
  arePixelBuffersEqual,
  clampGridSize,
  clearPixelBuffer,
  clonePixelBuffer,
  countOpaquePixels,
  createPixelBuffer,
  getPixel,
  isWithinBounds,
  parseGridDimensions,
  resizePixelBuffer,
  setPixel,
} from '../pixelBuffer';

describe('pixelBuffer', () => {
  it('clamps grid dimensions to [8, 100]', () => {
    expect(clampGridSize(1)).toBe(8);
    expect(clampGridSize(8)).toBe(8);
    expect(clampGridSize(32)).toBe(32);
    expect(clampGridSize(100)).toBe(100);
    expect(clampGridSize(256)).toBe(100);
  });

  it('creates transparent buffers with clamped dimensions and immutable pixel writes', () => {
    const buffer = createPixelBuffer(4, 150);
    expect(buffer.width).toBe(8);
    expect(buffer.height).toBe(100);
    expect(countOpaquePixels(buffer)).toBe(0);

    const updated = setPixel(buffer, 2, 3, '#ff0000');
    expect(getPixel(buffer, 2, 3)).toBeNull();
    expect(getPixel(updated, 2, 3)).toBe('#ff0000');
    expect(countOpaquePixels(updated)).toBe(1);
    expect(arePixelBuffersEqual(buffer, updated)).toBe(false);

    // No-op write returns the same buffer reference
    expect(setPixel(updated, 2, 3, '#ff0000')).toBe(updated);
    expect(setPixel(updated, -1, 0, '#00ff00')).toBe(updated);
    expect(isWithinBounds(updated, 7, 99)).toBe(true);
    expect(isWithinBounds(updated, 8, 0)).toBe(false);
  });

  it('clones and clears buffers cleanly', () => {
    const original = setPixel(createPixelBuffer(8, 8), 1, 1, '#112233');
    const cloned = clonePixelBuffer(original);
    expect(cloned).not.toBe(original);
    expect(arePixelBuffersEqual(original, cloned)).toBe(true);

    const cleared = clearPixelBuffer(original);
    expect(countOpaquePixels(cleared)).toBe(0);
    expect(countOpaquePixels(original)).toBe(1);
  });

  it('resizes buffers with top-left and center anchors', () => {
    let buffer = createPixelBuffer(8, 8);
    buffer = setPixel(buffer, 0, 0, '#ff0000');
    buffer = setPixel(buffer, 7, 7, '#00ff00');

    const topLeft = resizePixelBuffer(buffer, { width: 16, height: 16 }, 'top-left');
    expect(topLeft.width).toBe(16);
    expect(topLeft.height).toBe(16);
    expect(getPixel(topLeft, 0, 0)).toBe('#ff0000');
    expect(getPixel(topLeft, 7, 7)).toBe('#00ff00');

    const centered = resizePixelBuffer(buffer, { width: 16, height: 16 }, 'center');
    expect(getPixel(centered, 4, 4)).toBe('#ff0000');
    expect(getPixel(centered, 11, 11)).toBe('#00ff00');
  });

  it('validates user dimension inputs', () => {
    expect(parseGridDimensions('32', '64')).toEqual({ width: 32, height: 64 });
    expect(parseGridDimensions('4', '32')).toBeNull();
    expect(parseGridDimensions('32', '101')).toBeNull();
    expect(parseGridDimensions('abc', '16')).toBeNull();
  });
});
