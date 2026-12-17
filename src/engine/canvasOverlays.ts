/**
 * Pure TypeScript non-destructive HTML5 `<canvas>` overlay renderers:
 * shape previews, floating selections & dashed marquees, pixel/major tile grid lines,
 * mirror symmetry guides, and tracing reference images.
 */

import type {
  CanvasHoverOverlay,
  CanvasOnionSkinOverlay,
  CanvasPreviewOverlay,
  CanvasReferenceOverlay,
  CanvasRenderOptions,
  CanvasSelectionOverlay,
  CanvasToolOptions,
  GridDimensions,
  GridPoint,
  HexColor,
  MajorGridInterval,
  PixelBuffer,
} from '../types';
import { parseHexRgb, rgbToHex } from './colorUtils';
import { getBrushFootprint, isDitherCell } from './drawingTools';
import { computeDrawPlacement } from './imageImporter';
import { getPixel, isWithinBounds } from './pixelBuffer';
import { expandPointsWithSymmetry } from './symmetry';

/** Default grid overlay stroke color. */
export const DEFAULT_GRID_LINE_COLOR = 'rgba(0, 0, 0, 0.14)';

/** Default major tile subdivision guide line color. */
export const DEFAULT_MAJOR_GRID_LINE_COLOR = 'rgba(79, 70, 229, 0.58)';

const MAJOR_GRID_CYCLE: readonly MajorGridInterval[] = [0, 4, 8, 16];

/** Minimum effective cell size (in canvas pixels) at which grid lines are drawn. */
const MIN_GRID_LINE_CELL_SIZE = 3;

/** Default opacity used when overlaying live shape preview pixels. */
const DEFAULT_PREVIEW_ALPHA = 0.72;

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

export function drawPreviewOverlay(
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

export function drawSelectionFloatingPixels(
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

export function drawSelectionOutline(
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

export function drawGridOverlay(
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

export function drawSymmetryGuides(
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

const DEFAULT_ONION_SKIN_OPACITY = 0.3;
const ONION_PREV_TINT: readonly [number, number, number] = [239, 68, 68];
const ONION_NEXT_TINT: readonly [number, number, number] = [59, 130, 246];
const ONION_TINT_STRENGTH = 0.52;

/**
 * Blends a hex color toward a target RGB tint for readable onion-skin ghost frames.
 */
export function blendHexWithTint(
  hex: HexColor,
  tintRgb: readonly [number, number, number],
  strength: number = ONION_TINT_STRENGTH,
): HexColor {
  const [r, g, b] = parseHexRgb(hex);
  const t = Math.max(0, Math.min(1, strength));
  const inv = 1 - t;
  return rgbToHex(
    Math.round(r * inv + tintRgb[0] * t),
    Math.round(g * inv + tintRgb[1] * t),
    Math.round(b * inv + tintRgb[2] * t),
  );
}

function drawTintedGhostBuffer(
  ctx: CanvasRenderingContext2D,
  buffer: PixelBuffer,
  targetWidth: number,
  targetHeight: number,
  cellSize: number,
  tintRgb: readonly [number, number, number],
  opacity: number,
): void {
  if (opacity <= 0) {
    return;
  }

  const offsetX = Math.floor((targetWidth - buffer.width) / 2);
  const offsetY = Math.floor((targetHeight - buffer.height) / 2);
  const colorCache = new Map<HexColor, HexColor>();

  ctx.save();
  ctx.globalAlpha = opacity;
  let activeFill: string | null = null;

  for (let y = 0; y < buffer.height; y += 1) {
    const destY = y + offsetY;
    if (destY < 0 || destY >= targetHeight) {
      continue;
    }
    const rowOffset = y * buffer.width;
    const py = destY * cellSize;

    for (let x = 0; x < buffer.width; x += 1) {
      const destX = x + offsetX;
      if (destX < 0 || destX >= targetWidth) {
        continue;
      }
      const pixel = buffer.pixels[rowOffset + x];
      if (!pixel) {
        continue;
      }
      let tinted = colorCache.get(pixel);
      if (!tinted) {
        tinted = blendHexWithTint(pixel, tintRgb, ONION_TINT_STRENGTH);
        colorCache.set(pixel, tinted);
      }
      if (activeFill !== tinted) {
        ctx.fillStyle = tinted;
        activeFill = tinted;
      }
      ctx.fillRect(destX * cellSize, py, cellSize, cellSize);
    }
  }

  ctx.restore();
}

/**
 * Renders semi-transparent previous (red-tinted) and next (blue-tinted) animation frames
 * behind the active canvas layers for frame-by-frame animation reference.
 */
export function drawOnionSkinOverlay(
  ctx: CanvasRenderingContext2D,
  gridWidth: number,
  gridHeight: number,
  cellSize: number,
  onionSkinOverlay: CanvasOnionSkinOverlay | null | undefined,
): void {
  if (!onionSkinOverlay) {
    return;
  }

  const rawOpacity = onionSkinOverlay.opacity ?? DEFAULT_ONION_SKIN_OPACITY;
  const baseOpacity = Number.isFinite(rawOpacity)
    ? Math.max(0.05, Math.min(0.6, rawOpacity))
    : DEFAULT_ONION_SKIN_OPACITY;

  if (onionSkinOverlay.previousBuffer) {
    drawTintedGhostBuffer(
      ctx,
      onionSkinOverlay.previousBuffer,
      gridWidth,
      gridHeight,
      cellSize,
      ONION_PREV_TINT,
      baseOpacity,
    );
  }

  if (onionSkinOverlay.nextBuffer) {
    drawTintedGhostBuffer(
      ctx,
      onionSkinOverlay.nextBuffer,
      gridWidth,
      gridHeight,
      cellSize,
      ONION_NEXT_TINT,
      baseOpacity * 0.85,
    );
  }
}

export function drawReferenceOverlay(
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
 * Computes the exact primary and mirror-symmetry hover footprint overlay for
 * drawing tools (`pencil`, `eraser`, `shade`, `fill`, `line`, `rectangle`, `ellipse`),
 * matching brush size (`1..8px`), 2x2 Dither lattice, Alpha Lock, and Mirror Symmetry.
 * Returns `null` for non-drawing tools (`eyedropper`, `select`) or out-of-bounds points.
 */
export function buildHoverFootprintOverlay(
  hoverPoint: GridPoint | null,
  activeLayerBuffer: PixelBuffer,
  activeLayerAlphaLock: boolean,
  toolOptions: CanvasToolOptions,
): CanvasHoverOverlay | null {
  if (!hoverPoint || !isWithinBounds(activeLayerBuffer, hoverPoint.x, hoverPoint.y)) {
    return null;
  }

  const { activeTool, brushSize, ditherMode, shadeMode, symmetryMode, activeColor } =
    toolOptions;

  if (activeTool === 'eyedropper' || activeTool === 'select') {
    return null;
  }

  const isBrushTool =
    activeTool === 'pencil' || activeTool === 'eraser' || activeTool === 'shade';
  const rawPrimary = isBrushTool
    ? getBrushFootprint(hoverPoint, brushSize)
    : [{ x: Math.trunc(hoverPoint.x), y: Math.trunc(hoverPoint.y) }];

  const primaryOutlinePoints: GridPoint[] = [];
  const primaryKeySet = new Set<string>();
  for (const pt of rawPrimary) {
    if (!isWithinBounds(activeLayerBuffer, pt.x, pt.y)) {
      continue;
    }
    const key = `${pt.x},${pt.y}`;
    if (!primaryKeySet.has(key)) {
      primaryKeySet.add(key);
      primaryOutlinePoints.push(pt);
    }
  }

  if (primaryOutlinePoints.length === 0) {
    return null;
  }

  const mirrorOutlinePoints: GridPoint[] = [];
  if (symmetryMode !== 'none') {
    const expanded = expandPointsWithSymmetry(
      primaryOutlinePoints,
      activeLayerBuffer,
      symmetryMode,
    );
    for (const pt of expanded) {
      const key = `${pt.x},${pt.y}`;
      if (!primaryKeySet.has(key)) {
        mirrorOutlinePoints.push(pt);
      }
    }
  }

  const usesDither =
    ditherMode && (activeTool === 'pencil' || activeTool === 'shade');
  const requiresOpaqueTarget =
    activeTool === 'shade' || (activeLayerAlphaLock && activeTool !== 'eraser');
  const blockedByAlphaLock = activeTool === 'eraser' && activeLayerAlphaLock;

  const filterAffected = (points: readonly GridPoint[]): GridPoint[] => {
    if (blockedByAlphaLock) {
      return [];
    }
    return points.filter((pt) => {
      if (usesDither && !isDitherCell(pt.x, pt.y)) {
        return false;
      }
      if (requiresOpaqueTarget && getPixel(activeLayerBuffer, pt.x, pt.y) === null) {
        return false;
      }
      return true;
    });
  };

  const primaryFillPoints = filterAffected(primaryOutlinePoints);
  const mirrorFillPoints = filterAffected(mirrorOutlinePoints);

  const mode: CanvasHoverOverlay['mode'] =
    activeTool === 'eraser'
      ? 'erase'
      : activeTool === 'shade'
        ? shadeMode === 'lighten'
          ? 'shade-lighten'
          : 'shade-darken'
        : 'paint';

  return {
    primaryOutlinePoints,
    primaryFillPoints,
    mirrorOutlinePoints,
    mirrorFillPoints,
    fillColor: mode === 'paint' ? activeColor : null,
    mode,
  };
}

function traceCellGroupPerimeter(
  ctx: CanvasRenderingContext2D,
  points: readonly GridPoint[],
  cellSize: number,
): void {
  const pointSet = new Set<string>();
  for (const pt of points) {
    pointSet.add(`${pt.x},${pt.y}`);
  }

  ctx.beginPath();
  for (const pt of points) {
    const px = pt.x * cellSize;
    const py = pt.y * cellSize;

    if (!pointSet.has(`${pt.x},${pt.y - 1}`)) {
      ctx.moveTo(px, py + 0.5);
      ctx.lineTo(px + cellSize, py + 0.5);
    }
    if (!pointSet.has(`${pt.x},${pt.y + 1}`)) {
      ctx.moveTo(px, py + cellSize - 0.5);
      ctx.lineTo(px + cellSize, py + cellSize - 0.5);
    }
    if (!pointSet.has(`${pt.x - 1},${pt.y}`)) {
      ctx.moveTo(px + 0.5, py);
      ctx.lineTo(px + 0.5, py + cellSize);
    }
    if (!pointSet.has(`${pt.x + 1},${pt.y}`)) {
      ctx.moveTo(px + cellSize - 0.5, py);
      ctx.lineTo(px + cellSize - 0.5, py + cellSize);
    }
  }
}

function fillHoverCells(
  ctx: CanvasRenderingContext2D,
  points: readonly GridPoint[],
  cellSize: number,
  fillStyle: string,
  alpha: number,
): void {
  if (points.length === 0) {
    return;
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fillStyle;
  for (const pt of points) {
    ctx.fillRect(pt.x * cellSize, pt.y * cellSize, cellSize, cellSize);
  }
  ctx.restore();
}

/**
 * Renders the brush footprint and mirror-symmetry ghost hover preview on top of the canvas.
 */
export function drawHoverOverlay(
  ctx: CanvasRenderingContext2D,
  cellSize: number,
  hoverOverlay: CanvasHoverOverlay | null | undefined,
): void {
  if (!hoverOverlay) {
    return;
  }

  const {
    primaryOutlinePoints,
    primaryFillPoints,
    mirrorOutlinePoints,
    mirrorFillPoints,
    fillColor,
    mode,
  } = hoverOverlay;

  const resolvedFill =
    mode === 'paint'
      ? (fillColor ?? '#6366f1')
      : mode === 'erase'
        ? '#ef4444'
        : mode === 'shade-lighten'
          ? '#fef08a'
          : '#0f172a';
  const primaryFillAlpha =
    mode === 'paint' ? 0.52 : mode === 'erase' ? 0.24 : 0.32;
  const mirrorFillAlpha =
    mode === 'paint' ? 0.38 : mode === 'erase' ? 0.18 : 0.24;

  // 1. Semi-transparent ghost fills for primary and mirrored cells.
  fillHoverCells(ctx, primaryFillPoints, cellSize, resolvedFill, primaryFillAlpha);
  fillHoverCells(ctx, mirrorFillPoints, cellSize, resolvedFill, mirrorFillAlpha);

  // 2. Crisp dual-contrast outer perimeter for primary cursor footprint.
  if (primaryOutlinePoints.length > 0) {
    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(13, 16, 23, 0.72)';
    traceCellGroupPerimeter(ctx, primaryOutlinePoints, cellSize);
    ctx.stroke();

    ctx.lineWidth = 1.25;
    ctx.strokeStyle =
      mode === 'erase' ? 'rgba(248, 113, 113, 0.95)' : 'rgba(255, 255, 255, 0.92)';
    traceCellGroupPerimeter(ctx, primaryOutlinePoints, cellSize);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Cyan dashed ghost perimeter for mirrored symmetry footprints.
  if (mirrorOutlinePoints.length > 0) {
    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(13, 16, 23, 0.65)';
    ctx.setLineDash([4, 3]);
    traceCellGroupPerimeter(ctx, mirrorOutlinePoints, cellSize);
    ctx.stroke();

    ctx.lineWidth = 1.25;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.95)';
    ctx.setLineDash([4, 3]);
    traceCellGroupPerimeter(ctx, mirrorOutlinePoints, cellSize);
    ctx.stroke();
    ctx.restore();
  }
}
