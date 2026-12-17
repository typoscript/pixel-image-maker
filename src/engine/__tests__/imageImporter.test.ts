import { describe, expect, it } from 'vitest';
import {
  computeDrawPlacement,
  computeProportionalGridSize,
  countUniqueBufferColors,
  rgbaDataToPixelBuffer,
} from '../imageImporter';
import { getPixel } from '../pixelBuffer';

describe('imageImporter', () => {
  it('computes contain, cover, and stretch draw placements accurately', () => {
    // Wide 200x100 source into 100x100 target.
    const contain = computeDrawPlacement(200, 100, 100, 100, 'contain');
    expect(contain).toEqual({
      sx: 0,
      sy: 0,
      sw: 200,
      sh: 100,
      dx: 0,
      dy: 25,
      dw: 100,
      dh: 50,
    });

    const cover = computeDrawPlacement(200, 100, 100, 100, 'cover');
    expect(cover).toEqual({
      sx: 50,
      sy: 0,
      sw: 100,
      sh: 100,
      dx: 0,
      dy: 0,
      dw: 100,
      dh: 100,
    });

    const stretch = computeDrawPlacement(200, 100, 64, 32, 'stretch');
    expect(stretch).toEqual({
      sx: 0,
      sy: 0,
      sw: 200,
      sh: 100,
      dx: 0,
      dy: 0,
      dw: 64,
      dh: 32,
    });
  });

  it('computes proportional grid sizes clamped to supported bounds [8, 100]', () => {
    expect(computeProportionalGridSize(400, 200, 64)).toEqual({
      width: 64,
      height: 32,
    });
    expect(computeProportionalGridSize(100, 400, 64)).toEqual({
      width: 16,
      height: 64,
    });
    // Extreme aspect ratios clamp the short side to MIN_GRID_SIZE (8).
    expect(computeProportionalGridSize(1000, 10, 64)).toEqual({
      width: 64,
      height: 8,
    });
    expect(computeProportionalGridSize(0, 0, 32)).toEqual({
      width: 32,
      height: 32,
    });
  });

  it('converts RGBA byte buffers with alpha thresholding and optional quantization', () => {
    // 2x2 RGBA buffer: red (a=255), semi-transparent green (a=100), blue (a=200), transparent (a=0)
    const rgba = new Uint8ClampedArray([
      255, 0, 0, 255,
      0, 255, 0, 100,
      0, 0, 255, 200,
      255, 255, 0, 0,
    ]);

    const exact = rgbaDataToPixelBuffer(rgba, 2, 2, 128, 0);
    expect(getPixel(exact, 0, 0)).toBe('#ff0000');
    expect(getPixel(exact, 1, 0)).toBeNull();
    expect(getPixel(exact, 0, 1)).toBe('#0000ff');
    expect(getPixel(exact, 1, 1)).toBeNull();
    expect(countUniqueBufferColors(exact)).toBe(2);

    // Quantized conversion with many distinct opaque colors caps unique colors.
    const gradientRgba = new Uint8ClampedArray(16 * 4);
    for (let i = 0; i < 16; i += 1) {
      gradientRgba[i * 4] = i * 16;
      gradientRgba[i * 4 + 1] = 255 - i * 16;
      gradientRgba[i * 4 + 2] = (i % 4) * 64;
      gradientRgba[i * 4 + 3] = 255;
    }
    const quantized = rgbaDataToPixelBuffer(gradientRgba, 4, 4, 128, 8);
    expect(countUniqueBufferColors(quantized)).toBeLessThanOrEqual(8);
  });
});
