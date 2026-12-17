/**
 * Pure TypeScript real-time brush footprint and mirror-symmetry ghost hover
 * overlay calculator and HTML5 `<canvas>` renderer.
 */

import type {
  CanvasHoverOverlay,
  CanvasToolOptions,
  GridPoint,
  PixelBuffer,
} from '../types';
import { getBrushFootprint, isDitherCell } from './drawingTools';
import { getPixel, isWithinBounds } from './pixelBuffer';
import { expandPointsWithSymmetry } from './symmetry';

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

  const {
    activeTool,
    brushSize,
    ditherMode,
    ditherPattern = 'bayer2x2',
    shadeMode,
    symmetryMode,
    activeColor,
  } = toolOptions;

  if (
    activeTool === 'eyedropper' ||
    activeTool === 'select' ||
    activeTool === 'gradient'
  ) {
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
      if (usesDither && !isDitherCell(pt.x, pt.y, ditherPattern)) {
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
