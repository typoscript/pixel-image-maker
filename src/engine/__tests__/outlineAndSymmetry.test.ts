import { describe, expect, it } from 'vitest';
import { applyAutoOutline } from '../outline';
import { countOpaquePixels, createPixelBuffer, getPixel, setPixel } from '../pixelBuffer';
import {
  expandPointsWithSymmetry,
  getNextSymmetryMode,
  getSymmetricPoints,
} from '../symmetry';

describe('outline & symmetry', () => {
  it('generates 4-way and 8-way 1px outer borders without overwriting existing pixels', () => {
    const buffer = setPixel(createPixelBuffer(8, 8), 3, 3, '#ff0000');

    const fourWay = applyAutoOutline(buffer, '#000000', '4-way');
    expect(fourWay.changed).toBe(true);
    expect(getPixel(fourWay.buffer, 3, 3)).toBe('#ff0000');
    expect(getPixel(fourWay.buffer, 2, 3)).toBe('#000000');
    expect(getPixel(fourWay.buffer, 4, 3)).toBe('#000000');
    expect(getPixel(fourWay.buffer, 3, 2)).toBe('#000000');
    expect(getPixel(fourWay.buffer, 3, 4)).toBe('#000000');
    expect(getPixel(fourWay.buffer, 2, 2)).toBeNull();
    expect(countOpaquePixels(fourWay.buffer)).toBe(5);

    const eightWay = applyAutoOutline(buffer, '#000000', '8-way');
    expect(getPixel(eightWay.buffer, 2, 2)).toBe('#000000');
    expect(getPixel(eightWay.buffer, 4, 4)).toBe('#000000');
    expect(countOpaquePixels(eightWay.buffer)).toBe(9);
  });

  it('cycles symmetry modes and expands unique mirrored points', () => {
    expect(getNextSymmetryMode('none')).toBe('horizontal');
    expect(getNextSymmetryMode('horizontal')).toBe('vertical');
    expect(getNextSymmetryMode('vertical')).toBe('both');
    expect(getNextSymmetryMode('both')).toBe('none');

    const bounds = { width: 8, height: 8 };
    const quadrant = getSymmetricPoints({ x: 1, y: 2 }, bounds, 'both');
    expect(quadrant).toEqual([
      { x: 1, y: 2 },
      { x: 6, y: 2 },
      { x: 1, y: 5 },
      { x: 6, y: 5 },
    ]);

    // Deduplicates points that land on identical coordinates
    const expanded = expandPointsWithSymmetry(
      [
        { x: 1, y: 1 },
        { x: 6, y: 1 },
      ],
      bounds,
      'horizontal',
    );
    expect(expanded).toHaveLength(2);
  });
});
