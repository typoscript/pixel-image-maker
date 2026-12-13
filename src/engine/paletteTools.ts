/**
 * Pure TypeScript palette extraction and color-replacement operations.
 * Keep this module framework-agnostic (zero React dependencies).
 */

import type { GridPoint, HexColor, PixelBuffer, PixelColor } from '../types';
import { normalizeHexColor } from './colorUtils';
import { getPixelIndex, isWithinBounds } from './pixelBuffer';

export interface ExtractedColorEntry {
  color: HexColor;
  count: number;
}

export interface ColorReplaceResult {
  buffer: PixelBuffer;
  changed: boolean;
  replacedCount: number;
}

/**
 * Extracts all unique opaque colors from `buffer`, sorted by descending pixel frequency
 * (ties broken lexicographically by hex code).
 */
export function extractPaletteFromBuffer(
  buffer: PixelBuffer,
  maxColors?: number,
): ExtractedColorEntry[] {
  const counts = new Map<HexColor, number>();

  for (const pixel of buffer.pixels) {
    if (pixel === null) {
      continue;
    }
    const normalized = pixel.toLowerCase() as HexColor;
    counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
  }

  const entries: ExtractedColorEntry[] = [];
  for (const [color, count] of counts.entries()) {
    entries.push({ color, count });
  }

  entries.sort((a, b) => {
    if (b.count !== a.count) {
      return b.count - a.count;
    }
    return a.color.localeCompare(b.color);
  });

  if (maxColors !== undefined && Number.isFinite(maxColors) && maxColors > 0) {
    return entries.slice(0, Math.trunc(maxColors));
  }
  return entries;
}

/**
 * Replaces every occurrence of `sourceColor` with `targetColor` inside `buffer`
 * (or restricted to `maskPoints` when an active selection is supplied).
 * Preserves all transparent pixels (`null`) and returns the original buffer reference on no-op.
 */
export function replaceColorInBuffer(
  buffer: PixelBuffer,
  sourceColor: HexColor,
  targetColor: HexColor,
  maskPoints?: readonly GridPoint[] | null,
): ColorReplaceResult {
  const normalizedSource = normalizeHexColor(sourceColor);
  const normalizedTarget = normalizeHexColor(targetColor);

  if (!normalizedSource || !normalizedTarget || normalizedSource === normalizedTarget) {
    return {
      buffer,
      changed: false,
      replacedCount: 0,
    };
  }

  let nextPixels: PixelColor[] | null = null;
  let replacedCount = 0;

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
      if (current && current.toLowerCase() === normalizedSource) {
        if (!nextPixels) {
          nextPixels = [...buffer.pixels];
        }
        nextPixels[index] = normalizedTarget;
        replacedCount += 1;
      }
    }
  } else {
    for (let i = 0; i < buffer.pixels.length; i += 1) {
      const current = buffer.pixels[i];
      if (current && current.toLowerCase() === normalizedSource) {
        if (!nextPixels) {
          nextPixels = [...buffer.pixels];
        }
        nextPixels[i] = normalizedTarget;
        replacedCount += 1;
      }
    }
  }

  if (!nextPixels || replacedCount === 0) {
    return {
      buffer,
      changed: false,
      replacedCount: 0,
    };
  }

  return {
    buffer: {
      width: buffer.width,
      height: buffer.height,
      pixels: nextPixels,
    },
    changed: true,
    replacedCount,
  };
}
