import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HSL_ADJUSTMENT,
  adjustBufferHsl,
  adjustHexColorHsl,
} from '../colorAdjust';
import { hexToHsl, hslToHex, rgbToHsl } from '../colorUtils';
import { createPixelBuffer, getPixel, setPixel } from '../pixelBuffer';

describe('colorUtils HSL & colorAdjust', () => {
  it('converts primary, neutral, and arbitrary colors accurately between Hex and HSL', () => {
    expect(hexToHsl('#ff0000')).toEqual({ h: 0, s: 100, l: 50 });
    expect(hexToHsl('#00ff00')).toEqual({ h: 120, s: 100, l: 50 });
    expect(hexToHsl('#0000ff')).toEqual({ h: 240, s: 100, l: 50 });
    expect(hexToHsl('#000000')).toEqual({ h: 0, s: 0, l: 0 });
    expect(hexToHsl('#ffffff')).toEqual({ h: 0, s: 0, l: 100 });
    expect(rgbToHsl(128, 128, 128).s).toBe(0);

    expect(hslToHex(0, 100, 50)).toBe('#ff0000');
    expect(hslToHex(120, 100, 50)).toBe('#00ff00');
    expect(hslToHex(240, 100, 50)).toBe('#0000ff');
    expect(hslToHex(-120, 100, 50)).toBe('#0000ff'); // negative hue wraps cleanly
  });

  it('rotates hue, desaturates, and shifts lightness on single hex colors', () => {
    // Red rotated +120 deg -> pure green
    expect(
      adjustHexColorHsl('#ff0000', {
        hueShift: 120,
        saturationShift: 0,
        lightnessShift: 0,
      }),
    ).toBe('#00ff00');

    // Full desaturation -> neutral gray (#808080)
    expect(
      adjustHexColorHsl('#ff0000', {
        hueShift: 0,
        saturationShift: -100,
        lightnessShift: 0,
      }),
    ).toBe('#808080');

    // Lightness +50 from 50% -> pure white
    expect(
      adjustHexColorHsl('#ff0000', {
        hueShift: 0,
        saturationShift: 0,
        lightnessShift: 50,
      }),
    ).toBe('#ffffff');
  });

  it('adjusts buffers globally or scoped to a selection while keeping transparent cells untouched', () => {
    let buffer = createPixelBuffer(8, 8);
    buffer = setPixel(buffer, 1, 1, '#ff0000');
    buffer = setPixel(buffer, 5, 5, '#ff0000');

    // Zero delta is a no-op returning the original buffer reference
    const noop = adjustBufferHsl(buffer, DEFAULT_HSL_ADJUSTMENT);
    expect(noop.changed).toBe(false);
    expect(noop.buffer).toBe(buffer);

    // Selection-scoped hue shift only modifies pixel at (1, 1)
    const scoped = adjustBufferHsl(
      buffer,
      { hueShift: 240, saturationShift: 0, lightnessShift: 0 },
      [{ x: 1, y: 1 }],
    );
    expect(scoped.changed).toBe(true);
    expect(scoped.adjustedCount).toBe(1);
    expect(getPixel(scoped.buffer, 1, 1)).toBe('#0000ff');
    expect(getPixel(scoped.buffer, 5, 5)).toBe('#ff0000');
    expect(getPixel(scoped.buffer, 0, 0)).toBeNull();

    // Full layer adjustment
    const full = adjustBufferHsl(buffer, {
      hueShift: 120,
      saturationShift: 0,
      lightnessShift: 0,
    });
    expect(full.changed).toBe(true);
    expect(full.adjustedCount).toBe(2);
    expect(getPixel(full.buffer, 1, 1)).toBe('#00ff00');
    expect(getPixel(full.buffer, 5, 5)).toBe('#00ff00');
    expect(getPixel(full.buffer, 7, 7)).toBeNull();
  });
});
