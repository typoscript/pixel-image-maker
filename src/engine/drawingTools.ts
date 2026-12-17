/**
 * Pure TypeScript pixel buffer drawing operations:
 * - Stroke & point plotting
 * - Iterative 4-connected flood fill (safe up to 100x100)
 * - Eyedropper color sampling
 * - Unified drawing tool dispatch (re-exporting shape rasterizers from `shapeTools.ts`).
 */

import { MAX_BRUSH_SIZE, MIN_BRUSH_SIZE } from '../types';
import type {
  BrushShape,
  DitherPattern,
  DrawingTool,
  GridPoint,
  PixelBuffer,
  PixelColor,
  ShapeFillMode,
  SymmetryMode,
} from '../types';
import { isDitherCell } from './dither';
import { getPixel, getPixelIndex, isWithinBounds } from './pixelBuffer';
import { getBresenhamLinePoints, getShapePixels } from './shapeTools';
import { expandPointsWithSymmetry, getSymmetricPoints } from './symmetry';

export {
  applyDitherGradient,
  getBayerMatrixValue,
  getBayerThreshold,
  getNextDitherPattern,
  isDitherCell,
} from './dither';
export type { PixelGradientOptions, PixelGradientResult } from './dither';

export {
  constrainShapeEndPoint,
  constrainSquareEndPoint,
  getBresenhamLinePoints,
  getEllipsePixels,
  getLinePixels,
  getRectanglePixels,
  getShapePixels,
  isShapeTool,
} from './shapeTools';

/**
 * Result returned after applying a drawing tool action to a pixel buffer.
 */
export interface ToolOperationResult {
  buffer: PixelBuffer;
  changed: boolean;
  pickedColor?: PixelColor;
}

/**
 * Clamps a requested brush size to `[MIN_BRUSH_SIZE, MAX_BRUSH_SIZE]`.
 */
export function clampBrushSize(size: number): number {
  if (!Number.isFinite(size)) {
    return MIN_BRUSH_SIZE;
  }
  return Math.max(MIN_BRUSH_SIZE, Math.min(MAX_BRUSH_SIZE, Math.trunc(size)));
}

/**
 * Returns the centered grid footprint for a brush of `brushSize` (`1..8`) and `brushShape`
 * (`'square'` or `'circle'`) around `center`.
 * Sizes 1-2 are identical for square and circle; sizes 3-8 carve crisp symmetric pixel-art circles.
 */
export function getBrushFootprint(
  center: GridPoint,
  brushSize: number = 1,
  brushShape: BrushShape = 'square',
): GridPoint[] {
  const size = clampBrushSize(brushSize);
  const cx = Math.trunc(center.x);
  const cy = Math.trunc(center.y);
  if (size === 1) {
    return [{ x: cx, y: cy }];
  }

  const offset = Math.floor((size - 1) / 2);
  const startX = cx - offset;
  const startY = cy - offset;
  const result: GridPoint[] = [];

  if (brushShape === 'circle' && size >= 3) {
    const centerLocal = (size - 1) / 2;
    const radiusSq = size === 3 ? 1 : (size / 2) * (size / 2);

    for (let dy = 0; dy < size; dy += 1) {
      const ny = dy - centerLocal;
      for (let dx = 0; dx < size; dx += 1) {
        const nx = dx - centerLocal;
        if (nx * nx + ny * ny <= radiusSq) {
          result.push({ x: startX + dx, y: startY + dy });
        }
      }
    }
    return result;
  }

  for (let dy = 0; dy < size; dy += 1) {
    for (let dx = 0; dx < size; dx += 1) {
      result.push({ x: startX + dx, y: startY + dy });
    }
  }
  return result;
}

/**
 * Expands a list of stroke center coordinates into all cells covered by a `brushSize`
 * square or circle brush, deduplicating overlapping cells.
 */
export function expandPointsWithBrush(
  points: readonly GridPoint[],
  brushSize: number = 1,
  brushShape: BrushShape = 'square',
): GridPoint[] {
  const size = clampBrushSize(brushSize);
  if (size === 1) {
    return points.map((p) => ({ x: Math.trunc(p.x), y: Math.trunc(p.y) }));
  }

  const seen = new Set<string>();
  const expanded: GridPoint[] = [];

  for (const center of points) {
    const footprint = getBrushFootprint(center, size, brushShape);
    for (const cell of footprint) {
      const key = `${cell.x},${cell.y}`;
      if (!seen.has(key)) {
        seen.add(key);
        expanded.push(cell);
      }
    }
  }

  return expanded;
}

/**
 * Removes redundant L-shaped corner doubles from a sequential 1px freehand stroke path
 * so diagonal lines stay crisp and pixel-perfect.
 */
export function filterPixelPerfectPoints(
  points: readonly GridPoint[],
): GridPoint[] {
  if (points.length <= 2) {
    return points.map((p) => ({ x: Math.trunc(p.x), y: Math.trunc(p.y) }));
  }

  const filtered: GridPoint[] = [];
  let i = 0;

  while (i < points.length) {
    const prev = filtered[filtered.length - 1];
    const curr = points[i];
    const next = points[i + 1];

    if (!curr) {
      break;
    }

    const isCornerDouble =
      prev !== undefined &&
      next !== undefined &&
      Math.abs(curr.x - prev.x) + Math.abs(curr.y - prev.y) === 1 &&
      Math.abs(next.x - curr.x) + Math.abs(next.y - curr.y) === 1 &&
      Math.abs(next.x - prev.x) === 1 &&
      Math.abs(next.y - prev.y) === 1;

    if (isCornerDouble) {
      i += 1;
      continue;
    }

    filtered.push({ x: Math.trunc(curr.x), y: Math.trunc(curr.y) });
    i += 1;
  }

  return filtered;
}

/**
 * Plots an arbitrary list of integer grid points onto `buffer` with the given pixel color.
 * When `alphaLock` is `true`, transparent pixels cannot be painted and opaque pixels cannot be erased.
 * When `ditherMode` is `true`, only pixels matching `ditherPattern` are modified.
 * Returns the original buffer reference when no in-bounds pixel changes.
 */
export function drawPixelPoints(
  buffer: PixelBuffer,
  points: readonly GridPoint[],
  color: PixelColor,
  symmetryMode: SymmetryMode = 'none',
  alphaLock: boolean = false,
  ditherMode: boolean = false,
  ditherPattern: DitherPattern = 'bayer2x2',
): ToolOperationResult {
  if (alphaLock && color === null) {
    return { buffer, changed: false };
  }

  const effectivePoints =
    symmetryMode === 'none'
      ? points
      : expandPointsWithSymmetry(points, buffer, symmetryMode);
  let nextPixels: PixelColor[] | null = null;

  for (const point of effectivePoints) {
    if (!isWithinBounds(buffer, point.x, point.y)) {
      continue;
    }
    if (ditherMode && !isDitherCell(point.x, point.y, ditherPattern)) {
      continue;
    }

    const index = getPixelIndex(buffer, point.x, point.y);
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

  if (!nextPixels) {
    return {
      buffer,
      changed: false,
    };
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

/**
 * Draws a continuous stroke between `start` and `end` with the specified pixel color
 * (`null` erases pixels back to transparent), expanded to `brushSize` and mirrored if enabled.
 */
export function drawStrokeSegment(
  buffer: PixelBuffer,
  start: GridPoint,
  end: GridPoint,
  color: PixelColor,
  symmetryMode: SymmetryMode = 'none',
  brushSize: number = 1,
  alphaLock: boolean = false,
  ditherMode: boolean = false,
  ditherPattern: DitherPattern = 'bayer2x2',
  brushShape: BrushShape = 'square',
): ToolOperationResult {
  const linePoints = getBresenhamLinePoints(start, end);
  const brushPoints = expandPointsWithBrush(linePoints, brushSize, brushShape);
  return drawPixelPoints(
    buffer,
    brushPoints,
    color,
    symmetryMode,
    alphaLock,
    ditherMode,
    ditherPattern,
  );
}

/**
 * Performs a flood fill starting from `origin` (and its mirrored seed coordinates
 * when `symmetryMode` is enabled).
 * - `contiguous = true` (default): iterative 4-connected region fill using an explicit flat-index stack.
 * - `contiguous = false`: global color fill replacing every pixel matching the clicked color on the layer.
 */
export function floodFill(
  buffer: PixelBuffer,
  origin: GridPoint,
  replacementColor: PixelColor,
  symmetryMode: SymmetryMode = 'none',
  alphaLock: boolean = false,
  contiguous: boolean = true,
): ToolOperationResult {
  if (alphaLock && replacementColor === null) {
    return { buffer, changed: false };
  }

  const seeds = getSymmetricPoints(origin, buffer, symmetryMode);
  let currentBuffer = buffer;
  let anyChanged = false;

  for (const seed of seeds) {
    const step = floodFillSingle(
      currentBuffer,
      seed,
      replacementColor,
      alphaLock,
      contiguous,
    );
    if (step.changed) {
      currentBuffer = step.buffer;
      anyChanged = true;
    }
  }

  return {
    buffer: currentBuffer,
    changed: anyChanged,
  };
}

function floodFillSingle(
  buffer: PixelBuffer,
  origin: GridPoint,
  replacementColor: PixelColor,
  alphaLock: boolean = false,
  contiguous: boolean = true,
): ToolOperationResult {
  const startX = Math.trunc(origin.x);
  const startY = Math.trunc(origin.y);

  if (!isWithinBounds(buffer, startX, startY)) {
    return { buffer, changed: false };
  }

  const targetColor = getPixel(buffer, startX, startY);
  if (alphaLock && targetColor === null) {
    return { buffer, changed: false };
  }
  if (targetColor === replacementColor) {
    return { buffer, changed: false };
  }

  const { width, height } = buffer;
  const nextPixels = [...buffer.pixels];

  if (!contiguous) {
    let changed = false;
    for (let i = 0; i < nextPixels.length; i += 1) {
      if (nextPixels[i] === targetColor) {
        nextPixels[i] = replacementColor;
        changed = true;
      }
    }
    return {
      buffer: changed ? { width, height, pixels: nextPixels } : buffer,
      changed,
    };
  }

  const startIndex = startY * width + startX;

  nextPixels[startIndex] = replacementColor;
  const stack: number[] = [startIndex];

  while (stack.length > 0) {
    const currentIndex = stack.pop();
    if (currentIndex === undefined) {
      break;
    }

    const x = currentIndex % width;
    const y = (currentIndex - x) / width;

    if (x > 0) {
      const leftIndex = currentIndex - 1;
      if (nextPixels[leftIndex] === targetColor) {
        nextPixels[leftIndex] = replacementColor;
        stack.push(leftIndex);
      }
    }

    if (x + 1 < width) {
      const rightIndex = currentIndex + 1;
      if (nextPixels[rightIndex] === targetColor) {
        nextPixels[rightIndex] = replacementColor;
        stack.push(rightIndex);
      }
    }

    if (y > 0) {
      const upIndex = currentIndex - width;
      if (nextPixels[upIndex] === targetColor) {
        nextPixels[upIndex] = replacementColor;
        stack.push(upIndex);
      }
    }

    if (y + 1 < height) {
      const downIndex = currentIndex + width;
      if (nextPixels[downIndex] === targetColor) {
        nextPixels[downIndex] = replacementColor;
        stack.push(downIndex);
      }
    }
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

/**
 * Samples the color at the specified grid coordinate (`null` for transparent or out-of-bounds).
 */
export function pickPixelColor(buffer: PixelBuffer, point: GridPoint): PixelColor {
  return getPixel(buffer, Math.trunc(point.x), Math.trunc(point.y));
}

/**
 * Dispatches a single tool action at `point` (optionally interpolated from `previousPoint`).
 */
export function applyDrawingTool(
  buffer: PixelBuffer,
  tool: DrawingTool,
  point: GridPoint,
  activeColor: PixelColor,
  previousPoint?: GridPoint,
  shapeFillMode: ShapeFillMode = 'outline',
  constrainAspect: boolean = false,
  symmetryMode: SymmetryMode = 'none',
  brushSize: number = 1,
  alphaLock: boolean = false,
  ditherMode: boolean = false,
  contiguous: boolean = true,
  ditherPattern: DitherPattern = 'bayer2x2',
  brushShape: BrushShape = 'square',
): ToolOperationResult {
  switch (tool) {
    case 'pencil':
      return drawStrokeSegment(
        buffer,
        previousPoint ?? point,
        point,
        activeColor,
        symmetryMode,
        brushSize,
        alphaLock,
        ditherMode,
        ditherPattern,
        brushShape,
      );
    case 'eraser':
      return drawStrokeSegment(
        buffer,
        previousPoint ?? point,
        point,
        null,
        symmetryMode,
        brushSize,
        alphaLock,
        false,
        'bayer2x2',
        brushShape,
      );
    case 'shade':
    case 'gradient':
      return {
        buffer,
        changed: false,
      };
    case 'fill':
      return floodFill(
        buffer,
        point,
        activeColor,
        symmetryMode,
        alphaLock,
        contiguous,
      );
    case 'eyedropper':
      return {
        buffer,
        changed: false,
        pickedColor: pickPixelColor(buffer, point),
      };
    case 'select':
      return {
        buffer,
        changed: false,
      };
    case 'line':
    case 'rectangle':
    case 'ellipse': {
      const shapePoints = getShapePixels(
        tool,
        previousPoint ?? point,
        point,
        shapeFillMode,
        constrainAspect,
      );
      return drawPixelPoints(buffer, shapePoints, activeColor, symmetryMode, alphaLock);
    }
  }
}
