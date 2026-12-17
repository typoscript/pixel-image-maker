import { describe, expect, it } from 'vitest';
import {
  applyDitherGradient,
  getBayerThreshold,
  getNextDitherPattern,
  isDitherCell,
} from '../dither';
import { drawStrokeSegment } from '../drawingTools';
import {
  countOpaquePixels,
  createPixelBuffer,
  getPixel,
  setPixel,
} from '../pixelBuffer';

describe('dither & pixel gradient engine', () => {
  it('cycles dither patterns and enforces exact 4x4 Bayer tile densities (25%, 50%, 75%)', () => {
    expect(getNextDitherPattern('bayer2x2')).toBe('bayer4x4-25');
    expect(getNextDitherPattern('bayer4x4-25')).toBe('bayer4x4-50');
    expect(getNextDitherPattern('bayer4x4-50')).toBe('bayer4x4-75');
    expect(getNextDitherPattern('bayer4x4-75')).toBe('bayer2x2');

    let count2x2 = 0;
    let count25 = 0;
    let count50 = 0;
    let count75 = 0;
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        if (isDitherCell(x, y, 'bayer2x2')) count2x2 += 1;
        if (isDitherCell(x, y, 'bayer4x4-25')) count25 += 1;
        if (isDitherCell(x, y, 'bayer4x4-50')) count50 += 1;
        if (isDitherCell(x, y, 'bayer4x4-75')) count75 += 1;

        const t4 = getBayerThreshold(x, y, 'bayer4x4');
        expect(t4).toBeGreaterThan(0);
        expect(t4).toBeLessThan(1);
      }
    }

    expect(count2x2).toBe(8);
    expect(count25).toBe(4);
    expect(count50).toBe(8);
    expect(count75).toBe(12);

    // 4x4 brush with bayer4x4-25 paints exactly 4 of 16 cells
    const painted25 = drawStrokeSegment(
      createPixelBuffer(8, 8),
      { x: 3, y: 3 },
      { x: 3, y: 3 },
      '#ff0055',
      'none',
      4,
      false,
      true,
      'bayer4x4-25',
    );
    expect(countOpaquePixels(painted25.buffer)).toBe(4);
  });

  it('renders crisp 4x4 Bayer linear gradients using only start and end colors', () => {
    const buffer = createPixelBuffer(16, 8);
    const result = applyDitherGradient(
      buffer,
      { x: 0, y: 0 },
      { x: 15, y: 0 },
      {
        startColor: '#112233',
        endColor: '#eeffaa',
        gradientType: 'linear',
        ditherMatrix: 'bayer4x4',
      },
    );

    expect(result.changed).toBe(true);
    // Start column is 100% startColor; end column is 100% endColor
    for (let y = 0; y < 8; y += 1) {
      expect(getPixel(result.buffer, 0, y)).toBe('#112233');
      expect(getPixel(result.buffer, 15, y)).toBe('#eeffaa');
    }

    // Every pixel in the dithered gradient is strictly either startColor or endColor
    const uniqueColors = new Set(result.buffer.pixels);
    expect(uniqueColors).toEqual(new Set(['#112233', '#eeffaa']));

    // Mid-section contains a mix of both colors
    let midStartCount = 0;
    for (let y = 0; y < 8; y += 1) {
      if (getPixel(result.buffer, 7, y) === '#112233') {
        midStartCount += 1;
      }
    }
    expect(midStartCount).toBeGreaterThan(0);
    expect(midStartCount).toBeLessThan(8);
  });

  it('supports radial gradients, FG->Clear fading, smooth RGB mode, and alphaLock protection', () => {
    // Radial 2x2 Bayer gradient
    const radial = applyDitherGradient(
      createPixelBuffer(16, 16),
      { x: 8, y: 8 },
      { x: 14, y: 8 },
      {
        startColor: '#ff0000',
        endColor: '#0000ff',
        gradientType: 'radial',
        ditherMatrix: 'bayer2x2',
      },
    );
    expect(getPixel(radial.buffer, 8, 8)).toBe('#ff0000');
    expect(getPixel(radial.buffer, 0, 0)).toBe('#0000ff');

    // FG -> Clear preserves underlying pixels beyond the dither fade
    let existing = createPixelBuffer(8, 8);
    existing = setPixel(existing, 7, 0, '#00ff00');
    const fadeClear = applyDitherGradient(
      existing,
      { x: 0, y: 0 },
      { x: 7, y: 0 },
      {
        startColor: '#ff0000',
        endColor: null,
        gradientType: 'linear',
        ditherMatrix: 'bayer4x4',
      },
    );
    expect(getPixel(fadeClear.buffer, 0, 0)).toBe('#ff0000');
    expect(getPixel(fadeClear.buffer, 7, 0)).toBe('#00ff00');

    // Alpha Lock only paints over existing opaque pixels
    let sprite = createPixelBuffer(8, 8);
    sprite = setPixel(sprite, 1, 1, '#333333');
    sprite = setPixel(sprite, 6, 1, '#333333');
    const lockedGrad = applyDitherGradient(
      sprite,
      { x: 1, y: 1 },
      { x: 6, y: 1 },
      {
        startColor: '#ff0000',
        endColor: '#0000ff',
        gradientType: 'linear',
        ditherMatrix: 'bayer4x4',
        alphaLock: true,
      },
    );
    expect(countOpaquePixels(lockedGrad.buffer)).toBe(2);
    expect(getPixel(lockedGrad.buffer, 1, 1)).toBe('#ff0000');
    expect(getPixel(lockedGrad.buffer, 6, 1)).toBe('#0000ff');
    expect(getPixel(lockedGrad.buffer, 0, 0)).toBeNull();

    // Smooth RGB mode interpolates midpoint cleanly
    const smooth = applyDitherGradient(
      createPixelBuffer(9, 8),
      { x: 0, y: 0 },
      { x: 8, y: 0 },
      {
        startColor: '#000000',
        endColor: '#ffffff',
        gradientType: 'linear',
        ditherMatrix: 'none',
      },
    );
    expect(getPixel(smooth.buffer, 0, 0)).toBe('#000000');
    expect(getPixel(smooth.buffer, 4, 0)).toBe('#808080');
    expect(getPixel(smooth.buffer, 8, 0)).toBe('#ffffff');
  });
});
