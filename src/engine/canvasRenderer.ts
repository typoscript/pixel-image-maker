/**
 * Pure TypeScript HTML5 `<canvas>` renderer for crisp pixel art display.
 * Renders the entire grid onto a single canvas element with `imageSmoothingEnabled = false`.
 */

import type { CanvasRenderOptions, GridPoint, PixelBuffer } from '../types';
import { isWithinBounds } from './pixelBuffer';

/** Default checkerboard colors indicating transparent pixels. */
export const DEFAULT_CHECKERBOARD_COLORS = ['#ffffff', '#e5e7eb'] as const;

/** Default grid overlay stroke color. */
export const DEFAULT_GRID_LINE_COLOR = 'rgba(0, 0, 0, 0.14)';

/** Minimum effective cell size (in canvas pixels) at which grid lines are drawn. */
const MIN_GRID_LINE_CELL_SIZE = 3;

/** Default opacity used when overlaying live shape preview pixels. */
const DEFAULT_PREVIEW_ALPHA = 0.72;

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
 * Computes the backing-store pixel dimensions required to render `buffer` crisply.
 */
export function getCanvasDimensions(
  buffer: PixelBuffer,
  options: Pick<CanvasRenderOptions, 'pixelScale' | 'zoom'>,
): { width: number; height: number } {
  const cellSize = getEffectivePixelScale(options);
  return {
    width: buffer.width * cellSize,
    height: buffer.height * cellSize,
  };
}

/**
 * Renders the transparency checkerboard, pixel buffer contents, and optional grid overlay
 * onto a 2D canvas rendering context using crisp integer scaling.
 */
export function renderPixelBufferToCanvas(
  ctx: CanvasRenderingContext2D,
  buffer: PixelBuffer,
  options: CanvasRenderOptions,
): void {
  const cellSize = getEffectivePixelScale(options);
  const canvasWidth = buffer.width * cellSize;
  const canvasHeight = buffer.height * cellSize;

  if (ctx.canvas.width !== canvasWidth) {
    ctx.canvas.width = canvasWidth;
  }
  if (ctx.canvas.height !== canvasHeight) {
    ctx.canvas.height = canvasHeight;
  }

  ctx.imageSmoothingEnabled = false;

  const [lightColor, darkColor] =
    options.checkerboardColors ?? DEFAULT_CHECKERBOARD_COLORS;

  // 1. Draw transparency checkerboard background.
  ctx.fillStyle = lightColor;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  ctx.fillStyle = darkColor;
  for (let y = 0; y < buffer.height; y += 1) {
    const startX = y % 2 === 0 ? 1 : 0;
    const py = y * cellSize;
    for (let x = startX; x < buffer.width; x += 2) {
      ctx.fillRect(x * cellSize, py, cellSize, cellSize);
    }
  }

  // 2. Draw opaque pixels, batching horizontal runs of identical colors for speed at 100x100.
  let activeFillStyle: string | null = null;
  for (let y = 0; y < buffer.height; y += 1) {
    const rowOffset = y * buffer.width;
    const py = y * cellSize;
    let x = 0;

    while (x < buffer.width) {
      const color = buffer.pixels[rowOffset + x];
      if (!color) {
        x += 1;
        continue;
      }

      let runEnd = x + 1;
      while (runEnd < buffer.width && buffer.pixels[rowOffset + runEnd] === color) {
        runEnd += 1;
      }

      if (activeFillStyle !== color) {
        ctx.fillStyle = color;
        activeFillStyle = color;
      }
      ctx.fillRect(x * cellSize, py, (runEnd - x) * cellSize, cellSize);
      x = runEnd;
    }
  }

  // 3. Draw optional non-destructive preview overlay (e.g., active shape drag) without mutating `buffer`.
  if (options.previewOverlay && options.previewOverlay.points.length > 0) {
    const rawAlpha = options.previewOverlay.alpha ?? DEFAULT_PREVIEW_ALPHA;
    const clampedAlpha = Number.isFinite(rawAlpha)
      ? Math.max(0.05, Math.min(1, rawAlpha))
      : DEFAULT_PREVIEW_ALPHA;

    ctx.save();
    ctx.globalAlpha = clampedAlpha;
    ctx.fillStyle = options.previewOverlay.color;

    for (const point of options.previewOverlay.points) {
      if (!isWithinBounds(buffer, point.x, point.y)) {
        continue;
      }
      ctx.fillRect(point.x * cellSize, point.y * cellSize, cellSize, cellSize);
    }

    ctx.restore();
  }

  // 4. Draw optional 1px crisp grid overlay.
  if (options.showGrid && cellSize >= MIN_GRID_LINE_CELL_SIZE) {
    ctx.strokeStyle = options.gridLineColor ?? DEFAULT_GRID_LINE_COLOR;
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let x = 1; x < buffer.width; x += 1) {
      const lineX = x * cellSize + 0.5;
      ctx.moveTo(lineX, 0);
      ctx.lineTo(lineX, canvasHeight);
    }

    for (let y = 1; y < buffer.height; y += 1) {
      const lineY = y * cellSize + 0.5;
      ctx.moveTo(0, lineY);
      ctx.lineTo(canvasWidth, lineY);
    }

    ctx.stroke();
  }
}

/**
 * Maps client pointer coordinates on the canvas element to integer pixel grid coordinates.
 * Automatically accounts for CSS scaling and zoom via `getBoundingClientRect()`.
 * When `clampToBounds` is `true`, out-of-bounds coordinates are clamped to the nearest edge cell
 * (useful during drag-based shape drawing).
 */
export function clientPointToGridPoint(
  canvas: HTMLCanvasElement,
  buffer: PixelBuffer,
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

  const rawX = Math.floor((relativeX / rect.width) * buffer.width);
  const rawY = Math.floor((relativeY / rect.height) * buffer.height);

  if (clampToBounds) {
    return {
      x: Math.max(0, Math.min(buffer.width - 1, rawX)),
      y: Math.max(0, Math.min(buffer.height - 1, rawY)),
    };
  }

  if (!isWithinBounds(buffer, rawX, rawY)) {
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
