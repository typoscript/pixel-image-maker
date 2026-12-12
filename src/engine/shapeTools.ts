/**
 * Pure TypeScript pixel-grid shape rasterizers (Bresenham lines, rectangles, ellipses)
 * with outline/filled modes and Shift aspect-ratio constraint helpers.
 */

import type { DrawingTool, GridPoint, ShapeFillMode, ShapeTool } from '../types';

const TAN_22_5_DEG = Math.SQRT2 - 1;

/**
 * Type guard checking whether a drawing tool is a drag-based shape tool.
 */
export function isShapeTool(tool: DrawingTool): tool is ShapeTool {
  return tool === 'line' || tool === 'rectangle' || tool === 'ellipse';
}

/**
 * Constrains `end` relative to `start` so the resulting bounding box has equal width and height
 * (1:1 square / circle ratio), preserving the drag quadrant.
 */
export function constrainSquareEndPoint(start: GridPoint, end: GridPoint): GridPoint {
  const x0 = Math.trunc(start.x);
  const y0 = Math.trunc(start.y);
  const dx = Math.trunc(end.x) - x0;
  const dy = Math.trunc(end.y) - y0;

  const side = Math.max(Math.abs(dx), Math.abs(dy));
  if (side === 0) {
    return { x: x0, y: y0 };
  }

  const signX = dx >= 0 ? 1 : -1;
  const signY = dy >= 0 ? 1 : -1;

  return {
    x: x0 + signX * side,
    y: y0 + signY * side,
  };
}

/**
 * Constrains a shape drag endpoint when `Shift` is held:
 * - `rectangle` / `ellipse`: locks to a 1:1 square / circle.
 * - `line`: snaps to horizontal, vertical, or exact 45-degree diagonal angles.
 */
export function constrainShapeEndPoint(
  start: GridPoint,
  end: GridPoint,
  tool: ShapeTool,
): GridPoint {
  if (tool !== 'line') {
    return constrainSquareEndPoint(start, end);
  }

  const x0 = Math.trunc(start.x);
  const y0 = Math.trunc(start.y);
  const dx = Math.trunc(end.x) - x0;
  const dy = Math.trunc(end.y) - y0;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  if (absDx === 0 && absDy === 0) {
    return { x: x0, y: y0 };
  }

  if (absDy < absDx * TAN_22_5_DEG) {
    return { x: x0 + dx, y: y0 };
  }

  if (absDx < absDy * TAN_22_5_DEG) {
    return { x: x0, y: y0 + dy };
  }

  const diag = Math.max(absDx, absDy);
  return {
    x: x0 + (dx >= 0 ? diag : -diag),
    y: y0 + (dy >= 0 ? diag : -diag),
  };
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
 * Returns the integer pixel coordinates for a straight line from `start` to `end`
 * using Bresenham's line algorithm.
 */
export function getLinePixels(start: GridPoint, end: GridPoint): GridPoint[] {
  return getBresenhamLinePoints(start, end);
}

/**
 * Returns the integer pixel coordinates for a rectangle bounded by `start` and `end`
 * in either `outline` (border only) or `filled` mode.
 */
export function getRectanglePixels(
  start: GridPoint,
  end: GridPoint,
  fillMode: ShapeFillMode = 'outline',
): GridPoint[] {
  const x0 = Math.trunc(start.x);
  const y0 = Math.trunc(start.y);
  const x1 = Math.trunc(end.x);
  const y1 = Math.trunc(end.y);

  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);

  const points: GridPoint[] = [];

  if (fillMode === 'filled') {
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        points.push({ x, y });
      }
    }
    return points;
  }

  for (let x = minX; x <= maxX; x += 1) {
    points.push({ x, y: minY });
  }

  if (maxY > minY) {
    for (let x = minX; x <= maxX; x += 1) {
      points.push({ x, y: maxY });
    }
  }

  for (let y = minY + 1; y < maxY; y += 1) {
    points.push({ x: minX, y });
    if (maxX > minX) {
      points.push({ x: maxX, y });
    }
  }

  return points;
}

/**
 * Shared integer bounding-box midpoint ellipse stepper (Alois Zingl algorithm).
 * Invokes `onRowPair` for each symmetric horizontal span `(leftX, rightX)` at rows `y0` and `y1`.
 */
function forEachEllipseRowPair(
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  onRowPair: (leftX: number, rightX: number, y0: number, y1: number) => void,
): void {
  let x0 = minX;
  let x1 = maxX;
  let y0 = minY;
  let y1 = maxY;

  let a = x1 - x0;
  const b = y1 - y0;
  let b1 = b & 1;

  let dx = 4 * (1 - a) * b * b;
  let dy = 4 * (b1 + 1) * a * a;
  let err = dx + dy + b1 * a * a;

  y0 += Math.floor((b + 1) / 2);
  y1 = y0 - b1;
  a = 8 * a * a;
  b1 = 8 * b * b;

  do {
    onRowPair(x0, x1, y0, y1);

    const e2 = 2 * err;
    if (e2 <= dy) {
      y0 += 1;
      y1 -= 1;
      dy += a;
      err += dy;
    }
    if (e2 >= dx || 2 * err > dy) {
      x0 += 1;
      x1 -= 1;
      dx += b1;
      err += dx;
    }
  } while (x0 <= x1);

  while (y0 - y1 <= b) {
    onRowPair(x0 - 1, x1 + 1, y0, y1);
    y0 += 1;
    y1 -= 1;
  }
}

/**
 * Returns the integer pixel coordinates for an ellipse/circle inscribed inside the
 * bounding box defined by `start` and `end` using an integer bounding-box midpoint
 * ellipse rasterizer (supports both odd and even dimensions symmetrically).
 */
export function getEllipsePixels(
  start: GridPoint,
  end: GridPoint,
  fillMode: ShapeFillMode = 'outline',
): GridPoint[] {
  const minX = Math.min(Math.trunc(start.x), Math.trunc(end.x));
  const maxX = Math.max(Math.trunc(start.x), Math.trunc(end.x));
  const minY = Math.min(Math.trunc(start.y), Math.trunc(end.y));
  const maxY = Math.max(Math.trunc(start.y), Math.trunc(end.y));

  if (minX === maxX || minY === maxY) {
    const points: GridPoint[] = [];
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        points.push({ x, y });
      }
    }
    return points;
  }

  if (fillMode === 'filled') {
    const rowSpans = new Map<number, { min: number; max: number }>();

    const recordSpan = (rowY: number, leftX: number, rightX: number): void => {
      const clampedLeft = Math.min(leftX, rightX);
      const clampedRight = Math.max(leftX, rightX);
      const existing = rowSpans.get(rowY);
      if (existing) {
        if (clampedLeft < existing.min) existing.min = clampedLeft;
        if (clampedRight > existing.max) existing.max = clampedRight;
      } else {
        rowSpans.set(rowY, { min: clampedLeft, max: clampedRight });
      }
    };

    forEachEllipseRowPair(minX, minY, maxX, maxY, (leftX, rightX, y0, y1) => {
      recordSpan(y0, leftX, rightX);
      recordSpan(y1, leftX, rightX);
    });

    const points: GridPoint[] = [];
    for (let y = minY; y <= maxY; y += 1) {
      const span = rowSpans.get(y);
      if (!span) {
        continue;
      }
      for (let x = span.min; x <= span.max; x += 1) {
        points.push({ x, y });
      }
    }
    return points;
  }

  const seen = new Set<string>();
  const points: GridPoint[] = [];

  const addPoint = (x: number, y: number): void => {
    const key = `${x},${y}`;
    if (!seen.has(key)) {
      seen.add(key);
      points.push({ x, y });
    }
  };

  forEachEllipseRowPair(minX, minY, maxX, maxY, (leftX, rightX, y0, y1) => {
    addPoint(rightX, y0);
    addPoint(leftX, y0);
    addPoint(leftX, y1);
    addPoint(rightX, y1);
  });

  return points;
}

/**
 * Computes the pixel list for any drag-based shape tool (`line`, `rectangle`, `ellipse`),
 * optionally constraining aspect ratio when `Shift` is held.
 */
export function getShapePixels(
  tool: ShapeTool,
  start: GridPoint,
  end: GridPoint,
  fillMode: ShapeFillMode = 'outline',
  constrainAspect: boolean = false,
): GridPoint[] {
  const effectiveEnd = constrainAspect
    ? constrainShapeEndPoint(start, end, tool)
    : end;

  switch (tool) {
    case 'line':
      return getLinePixels(start, effectiveEnd);
    case 'rectangle':
      return getRectanglePixels(start, effectiveEnd, fillMode);
    case 'ellipse':
      return getEllipsePixels(start, effectiveEnd, fillMode);
  }
}
