/**
 * Pure TypeScript HTML5 `<canvas>` renderer for crisp pixel art display.
 * Renders single pixel buffers, 3x3 tiled previews, or multi-layer stacks onto a
 * single canvas element with `imageSmoothingEnabled = false`.
 */

import type {
  CanvasPreviewOverlay,
  CanvasRenderOptions,
  CanvasSelectionOverlay,
  Layer,
  LayerStack,
  PixelBuffer,
} from '../types';
import { getEffectivePixelScale } from './canvasCoordinates';
import { drawHoverOverlay } from './canvasHoverOverlay';
import {
  drawGridOverlay,
  drawOnionSkinOverlay,
  drawPreviewOverlay,
  drawReferenceOverlay,
  drawSelectionFloatingPixels,
  drawSelectionOutline,
  drawSymmetryGuides,
} from './canvasOverlays';
import { compositeLayerListWithAlpha } from './layerCompositor';
import type { CompositedLayerSurface } from './layerCompositor';
import { clonePixelBuffer, createPixelBuffer } from './pixelBuffer';

export type { CanvasRect } from './canvasCoordinates';
export {
  clientPointToFloatGridPoint,
  clientPointToGridPoint,
  clientPointToUnclampedGridPoint,
  getCanvasDimensions,
  getEffectivePixelScale,
  gridPointToCanvasRect,
} from './canvasCoordinates';
export { buildHoverFootprintOverlay } from './canvasHoverOverlay';
export {
  DEFAULT_GRID_LINE_COLOR,
  DEFAULT_MAJOR_GRID_LINE_COLOR,
  getMajorGridLinePositions,
  getNextMajorGridInterval,
} from './canvasOverlays';

/** Default checkerboard colors indicating transparent pixels. */
export const DEFAULT_CHECKERBOARD_COLORS = ['#ffffff', '#e5e7eb'] as const;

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

function drawCompositedSurface(
  ctx: CanvasRenderingContext2D,
  surface: CompositedLayerSurface,
  cellSize: number,
): void {
  const { width, height, pixels, alphas } = surface;
  let activeFillStyle: string | null = null;
  let activeAlpha = 1;

  ctx.save();
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width;
    const py = y * cellSize;
    let x = 0;

    while (x < width) {
      const color = pixels[rowOffset + x];
      const alpha = alphas[rowOffset + x] ?? 0;
      if (!color || alpha <= 0) {
        x += 1;
        continue;
      }

      let runEnd = x + 1;
      while (
        runEnd < width &&
        pixels[rowOffset + runEnd] === color &&
        Math.abs((alphas[rowOffset + runEnd] ?? 0) - alpha) < 0.001
      ) {
        runEnd += 1;
      }

      if (activeFillStyle !== color) {
        ctx.fillStyle = color;
        activeFillStyle = color;
      }
      if (Math.abs(activeAlpha - alpha) >= 0.001) {
        ctx.globalAlpha = alpha;
        activeAlpha = alpha;
      }
      ctx.fillRect(x * cellSize, py, (runEnd - x) * cellSize, cellSize);
      x = runEnd;
    }
  }
  ctx.restore();
}

function stampFloatingPixelsOntoBuffer(
  baseBuffer: PixelBuffer,
  selectionOverlay: CanvasSelectionOverlay,
): PixelBuffer {
  const { points, floatingPixels } = selectionOverlay;
  if (!floatingPixels || points.length === 0) {
    return baseBuffer;
  }
  const cloned = clonePixelBuffer(baseBuffer);
  for (let i = 0; i < points.length; i += 1) {
    const color = floatingPixels[i];
    const point = points[i];
    if (
      !color ||
      !point ||
      !Number.isInteger(point.x) ||
      !Number.isInteger(point.y) ||
      point.x < 0 ||
      point.y < 0 ||
      point.x >= cloned.width ||
      point.y >= cloned.height
    ) {
      continue;
    }
    cloned.pixels[point.y * cloned.width + point.x] = color;
  }
  return cloned;
}

function createPreviewVirtualLayer(
  width: number,
  height: number,
  previewOverlay: CanvasPreviewOverlay,
  activeLayer: Layer,
): Layer | null {
  if (previewOverlay.points.length === 0 || activeLayer.opacity <= 0) {
    return null;
  }
  const rawAlpha = previewOverlay.alpha ?? 0.72;
  const clampedAlpha = Number.isFinite(rawAlpha)
    ? Math.max(0.05, Math.min(1, rawAlpha))
    : 0.72;
  const previewBuffer = createPixelBuffer(width, height, null);
  for (const point of previewOverlay.points) {
    if (
      !Number.isInteger(point.x) ||
      !Number.isInteger(point.y) ||
      point.x < 0 ||
      point.y < 0 ||
      point.x >= width ||
      point.y >= height
    ) {
      continue;
    }
    previewBuffer.pixels[point.y * width + point.x] = previewOverlay.color;
  }
  return {
    id: '__preview__',
    name: '__preview__',
    visible: true,
    alphaLock: false,
    opacity: clampedAlpha * activeLayer.opacity,
    blendMode: activeLayer.blendMode,
    buffer: previewBuffer,
  };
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
  drawOnionSkinOverlay(
    ctx,
    stack.width,
    stack.height,
    cellSize,
    options.onionSkinOverlay,
  );

  const hasCustomBlendMode = stack.layers.some(
    (layer) => layer.visible && layer.opacity > 0 && layer.blendMode !== 'normal',
  );

  if (hasCustomBlendMode) {
    const effectiveLayers: Layer[] = [];
    for (const layer of stack.layers) {
      if (!layer.visible || layer.opacity <= 0) {
        continue;
      }

      const isActiveLayer = layer.id === stack.activeLayerId;
      let bufferToUse =
        isActiveLayer && activeLayerDraft ? activeLayerDraft : layer.buffer;

      if (isActiveLayer && options.selectionOverlay?.floatingPixels) {
        bufferToUse = stampFloatingPixelsOntoBuffer(
          bufferToUse,
          options.selectionOverlay,
        );
      }

      effectiveLayers.push(
        bufferToUse === layer.buffer ? layer : { ...layer, buffer: bufferToUse },
      );

      if (isActiveLayer && options.previewOverlay) {
        const previewLayer = createPreviewVirtualLayer(
          stack.width,
          stack.height,
          options.previewOverlay,
          layer,
        );
        if (previewLayer) {
          effectiveLayers.push(previewLayer);
        }
      }
    }

    const compositedSurface = compositeLayerListWithAlpha(
      effectiveLayers,
      stack.width,
      stack.height,
    );
    drawCompositedSurface(ctx, compositedSurface, cellSize);
  } else {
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

  if (options.hoverOverlay) {
    drawHoverOverlay(ctx, cellSize, options.hoverOverlay);
  }
}
