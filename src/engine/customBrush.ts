/**
 * Pure TypeScript Custom Stamp Brush engine:
 * Captures opaque pixels from an active selection into a centered multi-color stamp brush
 * and stamps it along Bresenham strokes with Mirror Symmetry, Alpha Lock, and Ordered Dither support.
 *
 * Zero React dependencies.
 */

import type {
  CustomStampBrush,
  DitherPattern,
  GridPoint,
  HexColor,
  PixelBuffer,
  PixelColor,
  PixelSelection,
  SymmetryMode,
} from '../types';
import { isDitherCell } from './dither';
import type { ToolOperationResult } from './drawingTools';
import { getPixel, getPixelIndex, isWithinBounds } from './pixelBuffer';
import { getTranslatedSelectionPoints } from './selection';
import { getBresenhamLinePoints } from './shapeTools';
import { getSymmetricPoints } from './symmetry';

/**
 * Extracts all opaque pixels inside `selection` (either lifted floating pixels or sampled
 * from `layerBuffer`) into a centered `CustomStampBrush`.
 * Returns `null` if the selection contains no opaque pixels.
 */
export function createCustomBrushFromSelection(
  layerBuffer: PixelBuffer,
  selection: PixelSelection,
): CustomStampBrush | null {
  const translatedPoints = getTranslatedSelectionPoints(selection);
  const entries: { x: number; y: number; color: HexColor }[] = [];

  for (let i = 0; i < translatedPoints.length; i += 1) {
    const pt = translatedPoints[i];
    if (!pt) {
      continue;
    }
    const color =
      selection.floatingPixels !== null
        ? (selection.floatingPixels[i] ?? null)
        : getPixel(layerBuffer, pt.x, pt.y);
    if (!color) {
      continue;
    }
    entries.push({ x: pt.x, y: pt.y, color });
  }

  if (entries.length === 0) {
    return null;
  }

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const entry of entries) {
    if (entry.x < minX) minX = entry.x;
    if (entry.y < minY) minY = entry.y;
    if (entry.x > maxX) maxX = entry.x;
    if (entry.y > maxY) maxY = entry.y;
  }

  const width = maxX - minX + 1;
  const height = maxY - minY + 1;
  const anchorX = minX + Math.floor((width - 1) / 2);
  const anchorY = minY + Math.floor((height - 1) / 2);

  const points: GridPoint[] = [];
  const pixels: HexColor[] = [];

  for (const entry of entries) {
    points.push({
      x: entry.x - anchorX,
      y: entry.y - anchorY,
    });
    pixels.push(entry.color);
  }

  return {
    width,
    height,
    points,
    pixels,
  };
}

/**
 * Stamps a multi-color `CustomStampBrush` along a Bresenham stroke segment from `start` to `end`,
 * respecting Mirror Symmetry, layer Alpha Lock, and optional ordered Bayer dithering.
 */
export function drawCustomBrushStroke(
  buffer: PixelBuffer,
  start: GridPoint,
  end: GridPoint,
  brush: CustomStampBrush,
  symmetryMode: SymmetryMode = 'none',
  alphaLock: boolean = false,
  ditherMode: boolean = false,
  ditherPattern: DitherPattern = 'bayer2x2',
): ToolOperationResult {
  if (brush.points.length === 0) {
    return { buffer, changed: false };
  }

  const lineCenters = getBresenhamLinePoints(start, end);
  let nextPixels: PixelColor[] | null = null;

  for (const center of lineCenters) {
    const cx = Math.trunc(center.x);
    const cy = Math.trunc(center.y);

    for (let i = 0; i < brush.points.length; i += 1) {
      const offset = brush.points[i];
      const color = brush.pixels[i];
      if (!offset || !color) {
        continue;
      }

      const rawTarget: GridPoint = { x: cx + offset.x, y: cy + offset.y };
      const targets =
        symmetryMode === 'none'
          ? [rawTarget]
          : getSymmetricPoints(rawTarget, buffer, symmetryMode);

      for (const target of targets) {
        if (!isWithinBounds(buffer, target.x, target.y)) {
          continue;
        }
        if (ditherMode && !isDitherCell(target.x, target.y, ditherPattern)) {
          continue;
        }

        const index = getPixelIndex(buffer, target.x, target.y);
        const current = nextPixels ? nextPixels[index] : buffer.pixels[index];
        if (alphaLock && current === null) {
          continue;
        }
        if (current === color) {
          continue;
        }

        if (!nextPixels) {
          nextPixels = [...buffer.pixels];
        }
        nextPixels[index] = color;
      }
    }
  }

  if (!nextPixels) {
    return { buffer, changed: false };
  }

  return {
    buffer: {
      width: buffer.width,
      height: buffer.height,
      pixels: nextPixels,
    },
    changed: true,
  };
}
