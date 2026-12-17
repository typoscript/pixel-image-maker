/**
 * Pure TypeScript canvas scaling and coordinate conversion utilities
 * mapping between DOM client points, integer grid cells, and canvas pixel rectangles.
 */

import type { CanvasRenderOptions, GridDimensions, GridPoint } from '../types';
import { isWithinBounds } from './pixelBuffer';

/**
 * Pixel rectangle in canvas backing-store coordinates.
 */
export interface CanvasRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Computes the crisp integer pixel size of a single grid cell after applying zoom.
 */
export function getEffectivePixelScale(
  options: Pick<CanvasRenderOptions, 'pixelScale' | 'zoom'>,
): number {
  const baseScale = Number.isFinite(options.pixelScale) ? options.pixelScale : 1;
  const zoom =
    options.zoom !== undefined && Number.isFinite(options.zoom) ? options.zoom : 1;
  return Math.max(1, Math.round(baseScale * zoom));
}

/**
 * Computes the backing-store pixel dimensions required to render a grid crisply.
 */
export function getCanvasDimensions(
  dimensions: GridDimensions,
  options: Pick<CanvasRenderOptions, 'pixelScale' | 'zoom'>,
): { width: number; height: number } {
  const cellSize = getEffectivePixelScale(options);
  return {
    width: dimensions.width * cellSize,
    height: dimensions.height * cellSize,
  };
}

/**
 * Maps client pointer coordinates on the canvas element to unclamped floating-point
 * grid coordinates (useful for smooth selection scale & rotation handle dragging).
 */
export function clientPointToFloatGridPoint(
  canvas: HTMLCanvasElement,
  dimensions: GridDimensions,
  clientX: number,
  clientY: number,
): GridPoint | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return null;
  }
  return {
    x: ((clientX - rect.left) / rect.width) * dimensions.width,
    y: ((clientY - rect.top) / rect.height) * dimensions.height,
  };
}

/**
 * Maps client pointer coordinates on the canvas element to unclamped integer grid coordinates.
 * Useful when dragging floating selections past canvas edges.
 */
export function clientPointToUnclampedGridPoint(
  canvas: HTMLCanvasElement,
  dimensions: GridDimensions,
  clientX: number,
  clientY: number,
): GridPoint | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return null;
  }
  return {
    x: Math.floor(((clientX - rect.left) / rect.width) * dimensions.width),
    y: Math.floor(((clientY - rect.top) / rect.height) * dimensions.height),
  };
}

/**
 * Maps client pointer coordinates on the canvas element to integer pixel grid coordinates.
 * Automatically accounts for CSS scaling and zoom via `getBoundingClientRect()`.
 * When `clampToBounds` is `true`, out-of-bounds coordinates are clamped to the nearest edge cell.
 */
export function clientPointToGridPoint(
  canvas: HTMLCanvasElement,
  dimensions: GridDimensions,
  clientX: number,
  clientY: number,
  clampToBounds: boolean = false,
): GridPoint | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return null;
  }

  const relativeX = clientX - rect.left;
  const relativeY = clientY - rect.top;

  if (
    !clampToBounds &&
    (relativeX < 0 ||
      relativeY < 0 ||
      relativeX >= rect.width ||
      relativeY >= rect.height)
  ) {
    return null;
  }

  const rawX = Math.floor((relativeX / rect.width) * dimensions.width);
  const rawY = Math.floor((relativeY / rect.height) * dimensions.height);

  if (clampToBounds) {
    return {
      x: Math.max(0, Math.min(dimensions.width - 1, rawX)),
      y: Math.max(0, Math.min(dimensions.height - 1, rawY)),
    };
  }

  if (
    !isWithinBounds(
      { width: dimensions.width, height: dimensions.height, pixels: [] },
      rawX,
      rawY,
    )
  ) {
    return null;
  }

  return { x: rawX, y: rawY };
}

/**
 * Maps a grid coordinate to its pixel rectangle in canvas backing-store coordinates.
 */
export function gridPointToCanvasRect(
  point: GridPoint,
  options: Pick<CanvasRenderOptions, 'pixelScale' | 'zoom'>,
): CanvasRect {
  const cellSize = getEffectivePixelScale(options);
  return {
    x: Math.trunc(point.x) * cellSize,
    y: Math.trunc(point.y) * cellSize,
    width: cellSize,
    height: cellSize,
  };
}
