import { describe, expect, it } from 'vitest';
import { hexToHsl } from '../colorUtils';
import { countOpaquePixels, createPixelBuffer, getPixel, setPixel } from '../pixelBuffer';
import { shadeHexColor, shadeStrokeSegment } from '../shading';

describe('shading', () => {
  it('darkens and lightens colors cleanly with optional pixel-art hue shifting', () => {
    const base = '#cc3333'; // vivid red (hue ~ 0, lightness ~ 50)
    const baseHsl = hexToHsl(base);

    const lightPlain = hexToHsl(
      shadeHexColor(base, { mode: 'lighten', strength: 10, hueShift: false }),
    );
    expect(lightPlain.l).toBeGreaterThan(baseHsl.l);
    expect(lightPlain.h).toBe(baseHsl.h);

    // Hue-shifted highlight shifts red toward warm yellow (+hue)
    const lightShifted = hexToHsl(
      shadeHexColor(base, { mode: 'lighten', strength: 10, hueShift: true }),
    );
    expect(lightShifted.l).toBeGreaterThan(baseHsl.l);
    expect(lightShifted.h).toBeGreaterThan(baseHsl.h);

    // Hue-shifted shadow shifts red toward cool crimson/violet (~350+)
    const darkShifted = hexToHsl(
      shadeHexColor(base, { mode: 'darken', strength: 10, hueShift: true }),
    );
    expect(darkShifted.l).toBeLessThan(baseHsl.l);
    expect(darkShifted.h).toBeGreaterThan(300);

    // Pure neutral grays do not acquire unwanted saturation when hueShift is enabled
    const grayShaded = hexToHsl(
      shadeHexColor('#808080', { mode: 'darken', strength: 10, hueShift: true }),
    );
    expect(grayShaded.s).toBe(0);
    expect(grayShaded.l).toBeLessThan(50);
  });

  it('shades each opaque pixel at most once per stroke, leaves transparent cells untouched, and supports dither & symmetry', () => {
    let buffer = createPixelBuffer(8, 8);
    buffer = setPixel(buffer, 1, 1, '#3b82f6');
    buffer = setPixel(buffer, 2, 1, '#3b82f6');
    buffer = setPixel(buffer, 6, 1, '#3b82f6');

    const visited = new Set<number>();
    const pass1 = shadeStrokeSegment(
      buffer,
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { mode: 'darken', strength: 10, hueShift: true },
      visited,
      'horizontal',
    );
    expect(pass1.changed).toBe(true);
    const firstShaded = getPixel(pass1.buffer, 1, 1);
    expect(firstShaded).not.toBe('#3b82f6');
    expect(getPixel(pass1.buffer, 6, 1)).toBe(firstShaded); // mirrored pixel shaded too
    expect(getPixel(pass1.buffer, 0, 0)).toBeNull(); // transparent untouched
    expect(countOpaquePixels(pass1.buffer)).toBe(3);

    // Re-crossing the same pixel within the SAME stroke (same visited set) is a no-op
    const sameStroke = shadeStrokeSegment(
      pass1.buffer,
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { mode: 'darken', strength: 10, hueShift: true },
      visited,
      'horizontal',
    );
    expect(sameStroke.changed).toBe(false);
    expect(getPixel(sameStroke.buffer, 1, 1)).toBe(firstShaded);

    // Dithered shading skips odd (x + y) cells
    const ditherVisited = new Set<number>();
    const dithered = shadeStrokeSegment(
      buffer,
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { mode: 'lighten', strength: 10, hueShift: false },
      ditherVisited,
      'none',
      1,
      true,
    );
    expect(getPixel(dithered.buffer, 1, 1)).not.toBe('#3b82f6'); // (1+1)%2 === 0
    expect(getPixel(dithered.buffer, 2, 1)).toBe('#3b82f6'); // (2+1)%2 === 1 skipped
  });
});
