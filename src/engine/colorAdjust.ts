/**
 * Pure TypeScript Hue / Saturation / Lightness (HSL) batch color adjustment engine.
 * Operates on full `PixelBuffer` layers or scoped selection masks while preserving transparency.
 */

import type { GridPoint, HexColor, PixelBuffer, PixelColor } from '../types';
import { hexToHsl, hslToHex } from './colorUtils';
import { getPixelIndex, isWithinBounds } from './pixelBuffer';

export interface HslAdjustmentOptions {
  /** Hue shift in degrees (`-180..180`). */
  hueShift: number;
  /** Saturation delta in percentage points (`-100..100`). */
  saturationShift: number;
  /** Lightness delta in percentage points (`-100..100`). */
  lightnessShift: number;
}

export interface HslAdjustResult {
  buffer: PixelBuffer;
  changed: boolean;
  adjustedCount: number;
}

export const DEFAULT_HSL_ADJUSTMENT: HslAdjustmentOptions = {
  hueShift: 0,
  saturationShift: 0,
  lightnessShift: 0,
};

/**
 * Applies a relative Hue / Saturation / Lightness delta to a single `#RRGGBB` hex color.
 */
export function adjustHexColorHsl(
  hex: HexColor,
  options: HslAdjustmentOptions,
): HexColor {
  if (
    options.hueShift === 0 &&
    options.saturationShift === 0 &&
    options.lightnessShift === 0
  ) {
    return hex.toLowerCase() as HexColor;
  }

  const hsl = hexToHsl(hex);
  const nextH = hsl.h + options.hueShift;
  const nextS = Math.max(0, Math.min(100, hsl.s + options.saturationShift));
  const nextL = Math.max(0, Math.min(100, hsl.l + options.lightnessShift));
  return hslToHex(nextH, nextS, nextL);
}

/**
 * Adjusts Hue, Saturation, and Lightness across all opaque pixels in `buffer`
 * (or restricted to `maskPoints` when an active selection is supplied).
 * Transparent (`null`) pixels are always preserved untouched.
 */
export function adjustBufferHsl(
  buffer: PixelBuffer,
  options: HslAdjustmentOptions,
  maskPoints?: readonly GridPoint[] | null,
): HslAdjustResult {
  if (
    options.hueShift === 0 &&
    options.saturationShift === 0 &&
    options.lightnessShift === 0
  ) {
    return { buffer, changed: false, adjustedCount: 0 };
  }

  const colorCache = new Map<HexColor, HexColor>();
  const transformColor = (source: HexColor): HexColor => {
    const key = source.toLowerCase() as HexColor;
    const cached = colorCache.get(key);
    if (cached) {
      return cached;
    }
    const next = adjustHexColorHsl(key, options);
    colorCache.set(key, next);
    return next;
  };

  let nextPixels: PixelColor[] | null = null;
  let adjustedCount = 0;

  if (maskPoints && maskPoints.length > 0) {
    const visited = new Set<number>();
    for (const point of maskPoints) {
      const x = Math.trunc(point.x);
      const y = Math.trunc(point.y);
      if (!isWithinBounds(buffer, x, y)) {
        continue;
      }
      const index = getPixelIndex(buffer, x, y);
      if (visited.has(index)) {
        continue;
      }
      visited.add(index);

      const current = buffer.pixels[index];
      if (!current) {
        continue;
      }
      const next = transformColor(current);
      if (next !== current.toLowerCase()) {
        if (!nextPixels) {
          nextPixels = [...buffer.pixels];
        }
        nextPixels[index] = next;
        adjustedCount += 1;
      }
    }
  } else {
    for (let i = 0; i < buffer.pixels.length; i += 1) {
      const current = buffer.pixels[i];
      if (!current) {
        continue;
      }
      const next = transformColor(current);
      if (next !== current.toLowerCase()) {
        if (!nextPixels) {
          nextPixels = [...buffer.pixels];
        }
        nextPixels[i] = next;
        adjustedCount += 1;
      }
    }
  }

  if (!nextPixels || adjustedCount === 0) {
    return { buffer, changed: false, adjustedCount: 0 };
  }

  return {
    buffer: {
      width: buffer.width,
      height: buffer.height,
      pixels: nextPixels,
    },
    changed: true,
    adjustedCount,
  };
}
