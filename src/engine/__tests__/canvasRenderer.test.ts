import { describe, expect, it } from 'vitest';
import { blendHexWithTint } from '../canvasOverlays';
import {
  getCanvasDimensions,
  getEffectivePixelScale,
  getMajorGridLinePositions,
  getNextMajorGridInterval,
  gridPointToCanvasRect,
} from '../canvasRenderer';

describe('canvasRenderer major grid guides and coordinate helpers', () => {
  it('cycles major grid intervals 0 -> 4 -> 8 -> 16 -> 0', () => {
    expect(getNextMajorGridInterval(0)).toBe(4);
    expect(getNextMajorGridInterval(4)).toBe(8);
    expect(getNextMajorGridInterval(8)).toBe(16);
    expect(getNextMajorGridInterval(16)).toBe(0);
  });

  it('computes interior subdivision positions cleanly for various grid sizes', () => {
    expect(getMajorGridLinePositions(16, 0)).toEqual([]);
    expect(getMajorGridLinePositions(16, 16)).toEqual([]);
    expect(getMajorGridLinePositions(16, 4)).toEqual([4, 8, 12]);
    expect(getMajorGridLinePositions(16, 8)).toEqual([8]);
    expect(getMajorGridLinePositions(32, 8)).toEqual([8, 16, 24]);
    expect(getMajorGridLinePositions(64, 16)).toEqual([16, 32, 48]);
    expect(getMajorGridLinePositions(100, 16)).toEqual([16, 32, 48, 64, 80, 96]);
  });

  it('computes crisp integer pixel scales, canvas dimensions, and cell rects', () => {
    expect(getEffectivePixelScale({ pixelScale: 10, zoom: 1.5 })).toBe(15);
    expect(getEffectivePixelScale({ pixelScale: 0, zoom: 0.25 })).toBe(1);
    expect(
      getCanvasDimensions({ width: 16, height: 12 }, { pixelScale: 8, zoom: 2 }),
    ).toEqual({ width: 256, height: 192 });
    expect(
      gridPointToCanvasRect({ x: 3, y: 4 }, { pixelScale: 10, zoom: 1 }),
    ).toEqual({ x: 30, y: 40, width: 10, height: 10 });
  });

  it('blends pixel colors cleanly toward onion-skin red/blue tints', () => {
    expect(blendHexWithTint('#000000', [255, 0, 0], 0)).toBe('#000000');
    expect(blendHexWithTint('#000000', [255, 0, 0], 1)).toBe('#ff0000');
    expect(blendHexWithTint('#000000', [200, 100, 50], 0.5)).toBe('#643219');
  });
});
