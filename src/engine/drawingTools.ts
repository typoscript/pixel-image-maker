/**
 * Pure TypeScript drawing algorithms (Bresenham line interpolation, stroke plotting,
 * iterative flood fill, and eyedropper color picking).
 */

import type { DrawingTool, GridPoint, PixelBuffer, PixelColor } from '../types';
import { getPixel, getPixelIndex, isWithinBounds } from './pixelBuffer';

/**
 * Result returned after applying a drawing tool action to a pixel buffer.
 */
export interface ToolOperationResult {
  buffer: PixelBuffer;
  changed: boolean;
  pickedColor?: PixelColor;
}

/**
 * Computes all discrete integer grid points along the segment from `start` to `end`
 * using Bresenham's line algorithm so fast pointer drags never leave gaps.
 */
export function getBresenhamLinePoints(start: GridPoint, end: GridPoint): GridPoint[] {
  let x0 = Math.trunc(start.x);
  let y0 = Math.trunc(start.y);
  const x1 = Math.trunc(end.x);
  const y1 = Math.trunc(end.y);

  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  const points: GridPoint[] = [];

  for (;;) {
    points.push({ x: x0, y: y0 });
    if (x0 === x1 && y0 === y1) {
      break;
    }

    const twiceErr = 2 * err;
    if (twiceErr > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (twiceErr < dx) {
      err += dx;
      y0 += sy;
    }
  }

  return points;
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
): ToolOperationResult {
  const points = getBresenhamLinePoints(start, end);
  let nextPixels: PixelColor[] | null = null;

  for (const point of points) {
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
 * Performs an iterative 4-connected flood fill starting from `origin`.
 * Uses an explicit stack of flat indices to avoid call-stack overflow even on `100x100` grids.
 */
export function floodFill(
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

    // Left neighbor
    if (x > 0) {
      const leftIndex = currentIndex - 1;
      if (nextPixels[leftIndex] === targetColor) {
        nextPixels[leftIndex] = replacementColor;
        stack.push(leftIndex);
      }
    }

    // Right neighbor
    if (x + 1 < width) {
      const rightIndex = currentIndex + 1;
      if (nextPixels[rightIndex] === targetColor) {
        nextPixels[rightIndex] = replacementColor;
        stack.push(rightIndex);
      }
    }

    // Up neighbor
    if (y > 0) {
      const upIndex = currentIndex - width;
      if (nextPixels[upIndex] === targetColor) {
        nextPixels[upIndex] = replacementColor;
        stack.push(upIndex);
      }
    }

    // Down neighbor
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
): ToolOperationResult {
  switch (tool) {
    case 'pencil':
      return drawStrokeSegment(buffer, previousPoint ?? point, point, activeColor);
    case 'eraser':
      return drawStrokeSegment(buffer, previousPoint ?? point, point, null);
    case 'fill':
      return floodFill(buffer, point, activeColor);
    case 'eyedropper':
      return {
        buffer,
        changed: false,
        pickedColor: pickPixelColor(buffer, point),
      };
  }
}
