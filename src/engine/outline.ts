/**
 * Pure TypeScript automatic pixel-art outline generator.
 * Paints a crisp 1px outer border around opaque pixels (across the entire layer
 * or limited to an active selection mask) without modifying existing opaque pixels.
 */

import type {
  GridPoint,
  HexColor,
  OutlineConnectivity,
  PixelBuffer,
} from '../types';
import type { ToolOperationResult } from './drawingTools';
import { getPixelIndex, isWithinBounds } from './pixelBuffer';

const FOUR_WAY_OFFSETS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const EIGHT_WAY_OFFSETS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

/**
 * Generates a 1px outer outline in `outlineColor` around opaque pixels in `buffer`.
 * - When `maskPoints` is provided and non-empty, only opaque pixels inside `maskPoints`
 *   generate outer border pixels.
 * - Uses `4-way` (cardinal neighbors) for classic crisp pixel-art outlines, or
 *   `8-way` (including diagonals) for thicker sticker-style outlines.
 * - Existing opaque pixels are never overwritten.
 */
export function applyAutoOutline(
  buffer: PixelBuffer,
  outlineColor: HexColor,
  connectivity: OutlineConnectivity = '4-way',
  maskPoints?: readonly GridPoint[] | null,
): ToolOperationResult {
  const { width, height, pixels } = buffer;
  const offsets =
    connectivity === '8-way' ? EIGHT_WAY_OFFSETS : FOUR_WAY_OFFSETS;

  let maskIndices: Set<number> | null = null;
  if (maskPoints && maskPoints.length > 0) {
    maskIndices = new Set<number>();
    for (const point of maskPoints) {
      if (isWithinBounds(buffer, point.x, point.y)) {
        maskIndices.add(getPixelIndex(buffer, point.x, point.y));
      }
    }
    if (maskIndices.size === 0) {
      return { buffer, changed: false };
    }
  }

  let nextPixels: (HexColor | null)[] | null = null;

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x;
      if (pixels[idx] === null) {
        continue;
      }
      if (maskIndices !== null && !maskIndices.has(idx)) {
        continue;
      }

      for (const [dx, dy] of offsets) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
          continue;
        }
        const neighborIdx = ny * width + nx;
        if (pixels[neighborIdx] !== null) {
          continue;
        }

        if (!nextPixels) {
          nextPixels = [...pixels];
        }
        nextPixels[neighborIdx] = outlineColor;
      }
    }
  }

  if (!nextPixels) {
    return { buffer, changed: false };
  }

  return {
    buffer: {
      width,
      height,
      pixels: nextPixels,
    },
    changed: true,
  };
}
