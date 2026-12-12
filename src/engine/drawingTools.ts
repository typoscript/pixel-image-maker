/**
 * Pure TypeScript pixel buffer drawing operations:
 * - Stroke & point plotting
 * - Iterative 4-connected flood fill (safe up to 100x100)
 * - Eyedropper color sampling
 * - Unified drawing tool dispatch (re-exporting shape rasterizers from `shapeTools.ts`).
 */

import type {
  DrawingTool,
  GridPoint,
  PixelBuffer,
  PixelColor,
  ShapeFillMode,
  SymmetryMode,
} from '../types';
import { getPixel, getPixelIndex, isWithinBounds } from './pixelBuffer';
import { getBresenhamLinePoints, getShapePixels } from './shapeTools';
import { expandPointsWithSymmetry, getSymmetricPoints } from './symmetry';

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
 * Plots an arbitrary list of integer grid points onto `buffer` with the given pixel color.
 * Returns the original buffer reference when no in-bounds pixel changes.
 */
export function drawPixelPoints(
  buffer: PixelBuffer,
  points: readonly GridPoint[],
  color: PixelColor,
  symmetryMode: SymmetryMode = 'none',
): ToolOperationResult {
  const effectivePoints =
    symmetryMode === 'none'
      ? points
      : expandPointsWithSymmetry(points, buffer, symmetryMode);
  let nextPixels: PixelColor[] | null = null;

  for (const point of effectivePoints) {
    if (!isWithinBounds(buffer, point.x, point.y)) {
      continue;
    }

    const index = getPixelIndex(buffer, point.x, point.y);
    const current = nextPixels ? nextPixels[index] : buffer.pixels[index];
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
 * (`null` erases pixels back to transparent).
 */
export function drawStrokeSegment(
  buffer: PixelBuffer,
  start: GridPoint,
  end: GridPoint,
  color: PixelColor,
  symmetryMode: SymmetryMode = 'none',
): ToolOperationResult {
  return drawPixelPoints(
    buffer,
    getBresenhamLinePoints(start, end),
    color,
    symmetryMode,
  );
}

/**
 * Performs an iterative 4-connected flood fill starting from `origin` (and its
 * mirrored seed coordinates when `symmetryMode` is enabled).
 * Uses an explicit stack of flat indices to avoid call-stack overflow even on `100x100` grids.
 */
export function floodFill(
  buffer: PixelBuffer,
  origin: GridPoint,
  replacementColor: PixelColor,
  symmetryMode: SymmetryMode = 'none',
): ToolOperationResult {
  const seeds = getSymmetricPoints(origin, buffer, symmetryMode);
  let currentBuffer = buffer;
  let anyChanged = false;

  for (const seed of seeds) {
    const step = floodFillSingle(currentBuffer, seed, replacementColor);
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
): ToolOperationResult {
  const startX = Math.trunc(origin.x);
  const startY = Math.trunc(origin.y);

  if (!isWithinBounds(buffer, startX, startY)) {
    return { buffer, changed: false };
  }

  const targetColor = getPixel(buffer, startX, startY);
  if (targetColor === replacementColor) {
    return { buffer, changed: false };
  }

  const { width, height } = buffer;
  const nextPixels = [...buffer.pixels];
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
): ToolOperationResult {
  switch (tool) {
    case 'pencil':
      return drawStrokeSegment(
        buffer,
        previousPoint ?? point,
        point,
        activeColor,
        symmetryMode,
      );
    case 'eraser':
      return drawStrokeSegment(
        buffer,
        previousPoint ?? point,
        point,
        null,
        symmetryMode,
      );
    case 'fill':
      return floodFill(buffer, point, activeColor, symmetryMode);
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
      return drawPixelPoints(buffer, shapePoints, activeColor, symmetryMode);
    }
  }
}
