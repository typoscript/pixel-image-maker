/**
 * Pure TypeScript HTML5 `<canvas>` renderer for crisp pixel art display.
 * Renders single pixel buffers or multi-layer stacks onto a single canvas element
 * with `imageSmoothingEnabled = false`.
 */

import type {
  CanvasPreviewOverlay,
  CanvasReferenceOverlay,
  CanvasRenderOptions,
  CanvasSelectionOverlay,
  GridDimensions,
  GridPoint,
  LayerStack,
  MajorGridInterval,
  PixelBuffer,
} from '../types';
import { computeDrawPlacement } from './imageImporter';
import { isWithinBounds } from './pixelBuffer';

/** Default checkerboard colors indicating transparent pixels. */
export const DEFAULT_CHECKERBOARD_COLORS = ['#ffffff', '#e5e7eb'] as const;

/** Default grid overlay stroke color. */
export const DEFAULT_GRID_LINE_COLOR = 'rgba(0, 0, 0, 0.14)';

/** Default major tile subdivision guide line color. */
export const DEFAULT_MAJOR_GRID_LINE_COLOR = 'rgba(79, 70, 229, 0.58)';

const MAJOR_GRID_CYCLE: readonly MajorGridInterval[] = [0, 4, 8, 16];

/**
 * Cycles the major grid interval (`0 -> 4 -> 8 -> 16 -> 0`).
 */
export function getNextMajorGridInterval(
  current: MajorGridInterval,
): MajorGridInterval {
  const index = MAJOR_GRID_CYCLE.indexOf(current);
  return MAJOR_GRID_CYCLE[(index + 1) % MAJOR_GRID_CYCLE.length] ?? 0;
}

/**
 * Computes interior grid-line indices for a major subdivision interval (`4`, `8`, or `16`).
 */
export function getMajorGridLinePositions(
  gridLength: number,
  interval: MajorGridInterval,
): number[] {
  if (interval <= 0 || gridLength <= interval) {
    return [];
  }
  const positions: number[] = [];
  for (let pos = interval; pos < gridLength; pos += interval) {
    positions.push(pos);
  }
  return positions;
}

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

function drawCheckerboard(
  ctx: CanvasRenderingContext2D,
  gridWidth: number,
  gridHeight: number,
  cellSize: number,
  options: CanvasRenderOptions,
): void {
  const [lightColor, darkColor] =
    options.checkerboardColors ?? DEFAULT_CHECKERBOARD_COLORS;

  ctx.fillStyle = lightColor;
  ctx.fillRect(0, 0, gridWidth * cellSize, gridHeight * cellSize);

  ctx.fillStyle = darkColor;
  for (let y = 0; y < gridHeight; y += 1) {
    const startX = y % 2 === 0 ? 1 : 0;
    const py = y * cellSize;
    for (let x = startX; x < gridWidth; x += 2) {
      ctx.fillRect(x * cellSize, py, cellSize, cellSize);
    }
  }
}

function drawBufferPixels(
  ctx: CanvasRenderingContext2D,
  buffer: PixelBuffer,
  cellSize: number,
  opacity: number = 1,
): void {
  if (opacity <= 0) {
    return;
  }

  const needsAlpha = opacity < 0.999;
  if (needsAlpha) {
    ctx.save();
    ctx.globalAlpha = opacity;
  }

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

  if (needsAlpha) {
    ctx.restore();
  }
}

function drawPreviewOverlay(
  ctx: CanvasRenderingContext2D,
  bounds: GridDimensions,
  cellSize: number,
  previewOverlay: CanvasPreviewOverlay,
  layerOpacity: number = 1,
): void {
  if (previewOverlay.points.length === 0 || layerOpacity <= 0) {
    return;
  }

  const rawAlpha = previewOverlay.alpha ?? DEFAULT_PREVIEW_ALPHA;
  const clampedAlpha = Number.isFinite(rawAlpha)
    ? Math.max(0.05, Math.min(1, rawAlpha))
    : DEFAULT_PREVIEW_ALPHA;

  ctx.save();
  ctx.globalAlpha = clampedAlpha * layerOpacity;
  ctx.fillStyle = previewOverlay.color;

  for (const point of previewOverlay.points) {
    if (
      !Number.isInteger(point.x) ||
      !Number.isInteger(point.y) ||
      point.x < 0 ||
      point.y < 0 ||
      point.x >= bounds.width ||
      point.y >= bounds.height
    ) {
      continue;
    }
    ctx.fillRect(point.x * cellSize, point.y * cellSize, cellSize, cellSize);
  }

  ctx.restore();
}

function drawSelectionFloatingPixels(
  ctx: CanvasRenderingContext2D,
  bounds: GridDimensions,
  cellSize: number,
  selectionOverlay: CanvasSelectionOverlay,
  layerOpacity: number = 1,
): void {
  const { points, floatingPixels } = selectionOverlay;
  if (!floatingPixels || points.length === 0 || layerOpacity <= 0) {
    return;
  }

  const needsAlpha = layerOpacity < 0.999;
  if (needsAlpha) {
    ctx.save();
    ctx.globalAlpha = layerOpacity;
  }

  let activeFill: string | null = null;
  for (let i = 0; i < points.length; i += 1) {
    const color = floatingPixels[i];
    const point = points[i];
    if (!color || !point) {
      continue;
    }
    if (
      !Number.isInteger(point.x) ||
      !Number.isInteger(point.y) ||
      point.x < 0 ||
      point.y < 0 ||
      point.x >= bounds.width ||
      point.y >= bounds.height
    ) {
      continue;
    }
    if (activeFill !== color) {
      ctx.fillStyle = color;
      activeFill = color;
    }
    ctx.fillRect(point.x * cellSize, point.y * cellSize, cellSize, cellSize);
  }

  if (needsAlpha) {
    ctx.restore();
  }
}

function drawSelectionOutline(
  ctx: CanvasRenderingContext2D,
  bounds: GridDimensions,
  cellSize: number,
  selectionOverlay: CanvasSelectionOverlay,
): void {
  if (selectionOverlay.points.length === 0) {
    return;
  }

  const selectedSet = new Set<string>();
  const visiblePoints: GridPoint[] = [];

  for (const point of selectionOverlay.points) {
    if (
      point.x < 0 ||
      point.y < 0 ||
      point.x >= bounds.width ||
      point.y >= bounds.height
    ) {
      continue;
    }
    const key = `${point.x},${point.y}`;
    if (!selectedSet.has(key)) {
      selectedSet.add(key);
      visiblePoints.push(point);
    }
  }

  if (visiblePoints.length === 0) {
    return;
  }

  const tracePerimeter = (): void => {
    ctx.beginPath();
    for (const point of visiblePoints) {
      const px = point.x * cellSize;
      const py = point.y * cellSize;

      // Top edge
      if (!selectedSet.has(`${point.x},${point.y - 1}`)) {
        ctx.moveTo(px, py + 0.5);
        ctx.lineTo(px + cellSize, py + 0.5);
      }
      // Bottom edge
      if (!selectedSet.has(`${point.x},${point.y + 1}`)) {
        ctx.moveTo(px, py + cellSize - 0.5);
        ctx.lineTo(px + cellSize, py + cellSize - 0.5);
      }
      // Left edge
      if (!selectedSet.has(`${point.x - 1},${point.y}`)) {
        ctx.moveTo(px + 0.5, py);
        ctx.lineTo(px + 0.5, py + cellSize);
      }
      // Right edge
      if (!selectedSet.has(`${point.x + 1},${point.y}`)) {
        ctx.moveTo(px + cellSize - 0.5, py);
        ctx.lineTo(px + cellSize - 0.5, py + cellSize);
      }
    }
  };

  ctx.save();
  ctx.lineWidth = 1.5;

  // High-contrast dual-stroke dashed marquee border (visible on both light and dark pixels).
  tracePerimeter();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.setLineDash([]);
  ctx.stroke();

  tracePerimeter();
  ctx.strokeStyle = '#111827';
  ctx.setLineDash([4, 4]);
  ctx.stroke();

  ctx.restore();
}

function drawGridOverlay(
  ctx: CanvasRenderingContext2D,
  gridWidth: number,
  gridHeight: number,
  cellSize: number,
  options: CanvasRenderOptions,
): void {
  const canvasWidth = gridWidth * cellSize;
  const canvasHeight = gridHeight * cellSize;

  if (options.showGrid && cellSize >= MIN_GRID_LINE_CELL_SIZE) {
    ctx.strokeStyle = options.gridLineColor ?? DEFAULT_GRID_LINE_COLOR;
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let x = 1; x < gridWidth; x += 1) {
      const lineX = x * cellSize + 0.5;
      ctx.moveTo(lineX, 0);
      ctx.lineTo(lineX, canvasHeight);
    }

    for (let y = 1; y < gridHeight; y += 1) {
      const lineY = y * cellSize + 0.5;
      ctx.moveTo(0, lineY);
      ctx.lineTo(canvasWidth, lineY);
    }

    ctx.stroke();
  }

  const majorInterval = options.majorGridInterval ?? 0;
  if (majorInterval <= 0) {
    return;
  }

  const xLines = getMajorGridLinePositions(gridWidth, majorInterval);
  const yLines = getMajorGridLinePositions(gridHeight, majorInterval);
  if (xLines.length === 0 && yLines.length === 0) {
    return;
  }

  const traceMajorLines = (): void => {
    ctx.beginPath();
    for (const x of xLines) {
      const lineX = x * cellSize + 0.5;
      ctx.moveTo(lineX, 0);
      ctx.lineTo(lineX, canvasHeight);
    }
    for (const y of yLines) {
      const lineY = y * cellSize + 0.5;
      ctx.moveTo(0, lineY);
      ctx.lineTo(canvasWidth, lineY);
    }
    ctx.stroke();
  };

  // Dual-pass subtle contrast stroke so major tile guides stay readable on both dark & light pixels.
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  traceMajorLines();

  ctx.lineWidth = 1;
  ctx.strokeStyle = DEFAULT_MAJOR_GRID_LINE_COLOR;
  traceMajorLines();
  ctx.restore();
}

function prepareCanvasSurface(
  ctx: CanvasRenderingContext2D,
  gridWidth: number,
  gridHeight: number,
  cellSize: number,
): void {
  const canvasWidth = gridWidth * cellSize;
  const canvasHeight = gridHeight * cellSize;

  if (ctx.canvas.width !== canvasWidth) {
    ctx.canvas.width = canvasWidth;
  }
  if (ctx.canvas.height !== canvasHeight) {
    ctx.canvas.height = canvasHeight;
  }

  ctx.imageSmoothingEnabled = false;
}

function drawSymmetryGuides(
  ctx: CanvasRenderingContext2D,
  gridWidth: number,
  gridHeight: number,
  cellSize: number,
  options: CanvasRenderOptions,
): void {
  const mode = options.symmetryMode ?? 'none';
  if (mode === 'none') {
    return;
  }

  const canvasWidth = gridWidth * cellSize;
  const canvasHeight = gridHeight * cellSize;
  const centerX = Math.floor((gridWidth * cellSize) / 2) + 0.5;
  const centerY = Math.floor((gridHeight * cellSize) / 2) + 0.5;

  const strokeAxis = (): void => {
    ctx.beginPath();
    if (mode === 'horizontal' || mode === 'both') {
      ctx.moveTo(centerX, 0);
      ctx.lineTo(centerX, canvasHeight);
    }
    if (mode === 'vertical' || mode === 'both') {
      ctx.moveTo(0, centerY);
      ctx.lineTo(canvasWidth, centerY);
    }
    ctx.stroke();
  };

  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(13, 16, 23, 0.72)';
  ctx.setLineDash([6, 4]);
  strokeAxis();

  ctx.lineWidth = 1.25;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.95)';
  ctx.setLineDash([6, 4]);
  strokeAxis();
  ctx.restore();
}

/**
 * Renders a single pixel buffer, transparency checkerboard, optional preview overlay,
 * and optional grid overlay onto a 2D canvas context using crisp integer scaling.
 */
export function renderPixelBufferToCanvas(
  ctx: CanvasRenderingContext2D,
  buffer: PixelBuffer,
  options: CanvasRenderOptions,
): void {
  const cellSize = getEffectivePixelScale(options);
  prepareCanvasSurface(ctx, buffer.width, buffer.height, cellSize);
  drawCheckerboard(ctx, buffer.width, buffer.height, cellSize, options);
  drawBufferPixels(ctx, buffer, cellSize, 1);

  if (options.previewOverlay) {
    drawPreviewOverlay(ctx, buffer, cellSize, options.previewOverlay, 1);
  }

  drawGridOverlay(ctx, buffer.width, buffer.height, cellSize, options);
  drawSymmetryGuides(ctx, buffer.width, buffer.height, cellSize, options);
}

/**
 * Renders `buffer` tiled seamlessly in a `tilesX x tilesY` grid (defaults to `3x3`)
 * onto a 2D canvas context using crisp integer scaling (`imageSmoothingEnabled = false`).
 */
export function renderTiledPixelBufferToCanvas(
  ctx: CanvasRenderingContext2D,
  buffer: PixelBuffer,
  options: CanvasRenderOptions,
  tilesX: number = 3,
  tilesY: number = 3,
): void {
  const countX = Math.max(1, Math.trunc(tilesX));
  const countY = Math.max(1, Math.trunc(tilesY));
  const cellSize = getEffectivePixelScale(options);
  const totalWidth = buffer.width * countX;
  const totalHeight = buffer.height * countY;

  prepareCanvasSurface(ctx, totalWidth, totalHeight, cellSize);
  drawCheckerboard(ctx, totalWidth, totalHeight, cellSize, options);

  const tilePixelWidth = buffer.width * cellSize;
  const tilePixelHeight = buffer.height * cellSize;

  for (let ty = 0; ty < countY; ty += 1) {
    for (let tx = 0; tx < countX; tx += 1) {
      ctx.save();
      ctx.translate(tx * tilePixelWidth, ty * tilePixelHeight);
      drawBufferPixels(ctx, buffer, cellSize, 1);
      ctx.restore();
    }
  }
}

function drawReferenceOverlay(
  ctx: CanvasRenderingContext2D,
  gridWidth: number,
  gridHeight: number,
  cellSize: number,
  referenceOverlay: CanvasReferenceOverlay | null | undefined,
  placement: 'behind' | 'above',
): void {
  if (
    !referenceOverlay ||
    !referenceOverlay.visible ||
    referenceOverlay.placement !== placement ||
    referenceOverlay.opacity <= 0
  ) {
    return;
  }

  const { image } = referenceOverlay;
  if (!image.complete || image.naturalWidth <= 0 || image.naturalHeight <= 0) {
    return;
  }

  const canvasWidth = gridWidth * cellSize;
  const canvasHeight = gridHeight * cellSize;
  const drawRect = computeDrawPlacement(
    image.naturalWidth,
    image.naturalHeight,
    canvasWidth,
    canvasHeight,
    referenceOverlay.fitMode,
  );

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(0.95, referenceOverlay.opacity));
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    image,
    drawRect.sx,
    drawRect.sy,
    drawRect.sw,
    drawRect.sh,
    drawRect.dx,
    drawRect.dy,
    drawRect.dw,
    drawRect.dh,
  );
  ctx.restore();
  ctx.imageSmoothingEnabled = false;
}

/**
 * Renders an entire multi-layer `LayerStack` bottom-to-top onto a single HTML5 `<canvas>`,
 * respecting per-layer visibility and opacity, substituting an optional in-progress draft
 * buffer for the active layer, and rendering shape previews at the active layer's z-order.
 */
export function renderLayerStackToCanvas(
  ctx: CanvasRenderingContext2D,
  stack: LayerStack,
  options: CanvasRenderOptions,
  activeLayerDraft?: PixelBuffer | null,
): void {
  const cellSize = getEffectivePixelScale(options);
  prepareCanvasSurface(ctx, stack.width, stack.height, cellSize);
  drawCheckerboard(ctx, stack.width, stack.height, cellSize, options);
  drawReferenceOverlay(
    ctx,
    stack.width,
    stack.height,
    cellSize,
    options.referenceOverlay,
    'behind',
  );

  for (const layer of stack.layers) {
    if (!layer.visible || layer.opacity <= 0) {
      continue;
    }

    const isActiveLayer = layer.id === stack.activeLayerId;
    const bufferToDraw =
      isActiveLayer && activeLayerDraft ? activeLayerDraft : layer.buffer;

    drawBufferPixels(ctx, bufferToDraw, cellSize, layer.opacity);

    if (isActiveLayer && options.selectionOverlay?.floatingPixels) {
      drawSelectionFloatingPixels(
        ctx,
        stack,
        cellSize,
        options.selectionOverlay,
        layer.opacity,
      );
    }

    if (isActiveLayer && options.previewOverlay) {
      drawPreviewOverlay(
        ctx,
        stack,
        cellSize,
        options.previewOverlay,
        layer.opacity,
      );
    }
  }

  drawReferenceOverlay(
    ctx,
    stack.width,
    stack.height,
    cellSize,
    options.referenceOverlay,
    'above',
  );

  drawGridOverlay(ctx, stack.width, stack.height, cellSize, options);
  drawSymmetryGuides(ctx, stack.width, stack.height, cellSize, options);

  if (options.selectionOverlay) {
    drawSelectionOutline(ctx, stack, cellSize, options.selectionOverlay);
  }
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
