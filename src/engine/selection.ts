/**
 * Pure TypeScript marquee selection and floating-pixel move engine.
 * Reuses rectangle and ellipse rasterizers from `shapeTools.ts` for region masks.
 */

import type {
  GridDimensions,
  GridPoint,
  PixelBuffer,
  PixelColor,
  PixelSelection,
  SelectionCombineMode,
  SelectionShape,
} from '../types';
import { drawPixelPoints } from './drawingTools';
import {
  arePixelBuffersEqual,
  clonePixelBuffer,
  getPixel,
  getPixelIndex,
  isWithinBounds,
} from './pixelBuffer';
import {
  constrainSquareEndPoint,
  getBresenhamLinePoints,
  getEllipsePixels,
  getRectanglePixels,
} from './shapeTools';

export interface SelectionMutationResult {
  buffer: PixelBuffer;
  changed: boolean;
}

export interface SelectionBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

function isPointInsideGrid(point: GridPoint, bounds: GridDimensions): boolean {
  return (
    Number.isInteger(point.x) &&
    Number.isInteger(point.y) &&
    point.x >= 0 &&
    point.y >= 0 &&
    point.x < bounds.width &&
    point.y < bounds.height
  );
}

/**
 * Computes the discrete pixel mask for a rectangular or elliptical marquee selection
 * clipped to the canvas bounds.
 */
export function getSelectionMaskPoints(
  shape: SelectionShape,
  start: GridPoint,
  end: GridPoint,
  bounds: GridDimensions,
  constrainAspect: boolean = false,
): GridPoint[] {
  const effectiveEnd = constrainAspect ? constrainSquareEndPoint(start, end) : end;
  const rawPoints =
    shape === 'ellipse'
      ? getEllipsePixels(start, effectiveEnd, 'filled')
      : getRectanglePixels(start, effectiveEnd, 'filled');

  return rawPoints.filter((point) => isPointInsideGrid(point, bounds));
}

/**
 * Creates a `PixelSelection` from drag start/end points, or `null` if no pixels are inside bounds.
 */
export function createSelectionFromBounds(
  shape: SelectionShape,
  start: GridPoint,
  end: GridPoint,
  bounds: GridDimensions,
  constrainAspect: boolean = false,
): PixelSelection | null {
  const basePoints = getSelectionMaskPoints(shape, start, end, bounds, constrainAspect);
  if (basePoints.length === 0) {
    return null;
  }

  return {
    shape,
    basePoints,
    offsetX: 0,
    offsetY: 0,
    floatingPixels: null,
    baseLayerBuffer: null,
  };
}

/**
 * Rasterizes a closed freehand lasso polygon path into a filled pixel mask clipped to `bounds`
 * using Bresenham boundary edges plus an exact scanline even-odd polygon fill.
 */
export function getLassoMaskPoints(
  rawPath: readonly GridPoint[],
  bounds: GridDimensions,
): GridPoint[] {
  if (rawPath.length === 0 || bounds.width <= 0 || bounds.height <= 0) {
    return [];
  }

  const vertices: GridPoint[] = [];
  for (const pt of rawPath) {
    const x = Math.trunc(pt.x);
    const y = Math.trunc(pt.y);
    const prev = vertices[vertices.length - 1];
    if (!prev || prev.x !== x || prev.y !== y) {
      vertices.push({ x, y });
    }
  }

  if (vertices.length === 0) {
    return [];
  }

  if (vertices.length === 1) {
    const only = vertices[0]!;
    return isPointInsideGrid(only, bounds) ? [only] : [];
  }

  const mask = new Uint8Array(bounds.width * bounds.height);
  const markPoint = (x: number, y: number): void => {
    if (x >= 0 && y >= 0 && x < bounds.width && y < bounds.height) {
      mask[y * bounds.width + x] = 1;
    }
  };

  // 1. Mark all closed polygon boundary pixels via Bresenham interpolation.
  for (let i = 0; i < vertices.length; i += 1) {
    const start = vertices[i]!;
    const end = vertices[(i + 1) % vertices.length]!;
    const edgePoints = getBresenhamLinePoints(start, end);
    for (const pt of edgePoints) {
      markPoint(pt.x, pt.y);
    }
  }

  // 2. Scanline even-odd interior fill for polygons with 3+ vertices.
  if (vertices.length >= 3) {
    let minY = bounds.height - 1;
    let maxY = 0;
    for (const v of vertices) {
      if (v.y < minY) minY = v.y;
      if (v.y > maxY) maxY = v.y;
    }
    const scanStartY = Math.max(0, minY);
    const scanEndY = Math.min(bounds.height - 1, maxY);
    const intersections: number[] = [];

    for (let y = scanStartY; y <= scanEndY; y += 1) {
      const py = y + 0.5;
      intersections.length = 0;

      for (let i = 0; i < vertices.length; i += 1) {
        const p1 = vertices[i]!;
        const p2 = vertices[(i + 1) % vertices.length]!;
        const y1 = p1.y + 0.5;
        const y2 = p2.y + 0.5;

        if ((y1 <= py && y2 > py) || (y2 <= py && y1 > py)) {
          const x1 = p1.x + 0.5;
          const x2 = p2.x + 0.5;
          const ix = x1 + ((py - y1) * (x2 - x1)) / (y2 - y1);
          intersections.push(ix);
        }
      }

      if (intersections.length < 2) {
        continue;
      }

      intersections.sort((a, b) => a - b);
      for (let k = 0; k + 1 < intersections.length; k += 2) {
        const left = intersections[k]!;
        const right = intersections[k + 1]!;
        const startX = Math.max(0, Math.ceil(left - 0.5));
        const endX = Math.min(bounds.width - 1, Math.floor(right - 0.5));
        const rowOffset = y * bounds.width;
        for (let x = startX; x <= endX; x += 1) {
          mask[rowOffset + x] = 1;
        }
      }
    }
  }

  const result: GridPoint[] = [];
  for (let y = 0; y < bounds.height; y += 1) {
    const rowOffset = y * bounds.width;
    for (let x = 0; x < bounds.width; x += 1) {
      if (mask[rowOffset + x] === 1) {
        result.push({ x, y });
      }
    }
  }

  return result;
}

/**
 * Creates a freehand Lasso `PixelSelection` from a dragged vertex path,
 * or `null` if no pixels fall inside `bounds`.
 */
export function createLassoSelection(
  rawPath: readonly GridPoint[],
  bounds: GridDimensions,
): PixelSelection | null {
  const basePoints = getLassoMaskPoints(rawPath, bounds);
  if (basePoints.length === 0) {
    return null;
  }

  return {
    shape: 'lasso',
    basePoints,
    offsetX: 0,
    offsetY: 0,
    floatingPixels: null,
    baseLayerBuffer: null,
  };
}

/**
 * Combines an existing selection point list with a newly dragged region using
 * `'replace'`, `'add'` (union), or `'subtract'` (difference).
 */
export function combineSelectionPoints(
  existingPoints: readonly GridPoint[],
  nextPoints: readonly GridPoint[],
  mode: SelectionCombineMode,
): GridPoint[] {
  if (mode === 'replace') {
    return nextPoints.map((pt) => ({ x: Math.trunc(pt.x), y: Math.trunc(pt.y) }));
  }

  if (mode === 'add') {
    const seen = new Set<string>();
    const merged: GridPoint[] = [];
    for (const pt of existingPoints) {
      const x = Math.trunc(pt.x);
      const y = Math.trunc(pt.y);
      const key = `${x},${y}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push({ x, y });
      }
    }
    for (const pt of nextPoints) {
      const x = Math.trunc(pt.x);
      const y = Math.trunc(pt.y);
      const key = `${x},${y}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push({ x, y });
      }
    }
    return merged;
  }

  const removeSet = new Set<string>();
  for (const pt of nextPoints) {
    removeSet.add(`${Math.trunc(pt.x)},${Math.trunc(pt.y)}`);
  }

  const remaining: GridPoint[] = [];
  for (const pt of existingPoints) {
    const x = Math.trunc(pt.x);
    const y = Math.trunc(pt.y);
    if (!removeSet.has(`${x},${y}`)) {
      remaining.push({ x, y });
    }
  }
  return remaining;
}

/**
 * Produces a new static `PixelSelection` by combining `existing` with `nextPoints`
 * under `mode` (`'replace'`, `'add'`, or `'subtract'`).
 * Returns `null` when the resulting selection is empty.
 */
export function combineSelections(
  existing: PixelSelection | null,
  nextPoints: readonly GridPoint[],
  shape: SelectionShape,
  mode: SelectionCombineMode,
): PixelSelection | null {
  const existingPoints = existing ? getTranslatedSelectionPoints(existing) : [];
  const combined = combineSelectionPoints(existingPoints, nextPoints, mode);
  if (combined.length === 0) {
    return null;
  }

  return {
    shape,
    basePoints: combined,
    offsetX: 0,
    offsetY: 0,
    floatingPixels: null,
    baseLayerBuffer: null,
  };
}

/**
 * Inverts a selection mask across `bounds`, selecting every canvas pixel that was not
 * previously selected. Returns `null` if the entire canvas was already selected.
 */
export function invertSelection(
  selection: PixelSelection,
  bounds: GridDimensions,
): PixelSelection | null {
  if (bounds.width <= 0 || bounds.height <= 0) {
    return null;
  }

  const selected = new Uint8Array(bounds.width * bounds.height);
  for (const pt of getTranslatedSelectionPoints(selection)) {
    if (isPointInsideGrid(pt, bounds)) {
      selected[pt.y * bounds.width + pt.x] = 1;
    }
  }

  const invertedPoints: GridPoint[] = [];
  for (let y = 0; y < bounds.height; y += 1) {
    const rowOffset = y * bounds.width;
    for (let x = 0; x < bounds.width; x += 1) {
      if (selected[rowOffset + x] === 0) {
        invertedPoints.push({ x, y });
      }
    }
  }

  if (invertedPoints.length === 0) {
    return null;
  }

  return {
    shape: 'rectangle',
    basePoints: invertedPoints,
    offsetX: 0,
    offsetY: 0,
    floatingPixels: null,
    baseLayerBuffer: null,
  };
}

/**
 * Creates a Magic Wand selection from `origin`.
 * - `contiguous = true` (default): 4-connected flood selection (exact clicked color, or entire connected opaque shape when `matchAnyOpaque = true`).
 * - `contiguous = false`: global selection across the entire layer (all pixels matching the clicked color, or all opaque pixels when `matchAnyOpaque = true`).
 * Returns `null` when clicking an empty transparent pixel or out-of-bounds coordinate.
 */
export function createWandSelection(
  buffer: PixelBuffer,
  origin: GridPoint,
  matchAnyOpaque: boolean = false,
  contiguous: boolean = true,
): PixelSelection | null {
  const startX = Math.trunc(origin.x);
  const startY = Math.trunc(origin.y);

  if (!isWithinBounds(buffer, startX, startY)) {
    return null;
  }

  const targetColor = getPixel(buffer, startX, startY);
  if (targetColor === null) {
    return null;
  }

  const { width, height, pixels } = buffer;
  const basePoints: GridPoint[] = [];

  const matches = (index: number): boolean => {
    const pixel = pixels[index];
    if (pixel === null) {
      return false;
    }
    return matchAnyOpaque ? true : pixel === targetColor;
  };

  if (!contiguous) {
    for (let y = 0; y < height; y += 1) {
      const rowOffset = y * width;
      for (let x = 0; x < width; x += 1) {
        if (matches(rowOffset + x)) {
          basePoints.push({ x, y });
        }
      }
    }

    if (basePoints.length === 0) {
      return null;
    }

    return {
      shape: 'wand',
      basePoints,
      offsetX: 0,
      offsetY: 0,
      floatingPixels: null,
      baseLayerBuffer: null,
    };
  }

  const visited = new Uint8Array(width * height);
  const startIndex = startY * width + startX;
  visited[startIndex] = 1;

  const stack: number[] = [startIndex];

  while (stack.length > 0) {
    const currentIndex = stack.pop();
    if (currentIndex === undefined) {
      break;
    }

    const x = currentIndex % width;
    const y = (currentIndex - x) / width;
    basePoints.push({ x, y });

    if (x > 0) {
      const left = currentIndex - 1;
      if (visited[left] === 0 && matches(left)) {
        visited[left] = 1;
        stack.push(left);
      }
    }
    if (x + 1 < width) {
      const right = currentIndex + 1;
      if (visited[right] === 0 && matches(right)) {
        visited[right] = 1;
        stack.push(right);
      }
    }
    if (y > 0) {
      const up = currentIndex - width;
      if (visited[up] === 0 && matches(up)) {
        visited[up] = 1;
        stack.push(up);
      }
    }
    if (y + 1 < height) {
      const down = currentIndex + width;
      if (visited[down] === 0 && matches(down)) {
        visited[down] = 1;
        stack.push(down);
      }
    }
  }

  return {
    shape: 'wand',
    basePoints,
    offsetX: 0,
    offsetY: 0,
    floatingPixels: null,
    baseLayerBuffer: null,
  };
}

/**
 * Creates a rectangular selection covering the entire canvas (`Ctrl/Cmd+A`).
 */
export function createFullCanvasSelection(bounds: GridDimensions): PixelSelection {
  const basePoints = getRectanglePixels(
    { x: 0, y: 0 },
    { x: bounds.width - 1, y: bounds.height - 1 },
    'filled',
  );

  return {
    shape: 'rectangle',
    basePoints,
    offsetX: 0,
    offsetY: 0,
    floatingPixels: null,
    baseLayerBuffer: null,
  };
}

/**
 * Returns the selection's current translated pixel coordinates.
 */
export function getTranslatedSelectionPoints(selection: PixelSelection): GridPoint[] {
  if (selection.offsetX === 0 && selection.offsetY === 0) {
    return selection.basePoints;
  }
  return selection.basePoints.map((point) => ({
    x: point.x + selection.offsetX,
    y: point.y + selection.offsetY,
  }));
}

/**
 * Computes the clipped integer bounding box of a selection inside `canvasBounds`.
 * Returns `null` if no selected pixels lie inside the canvas.
 */
export function getSelectionBounds(
  selection: PixelSelection,
  canvasBounds: GridDimensions,
): SelectionBounds | null {
  const points = getTranslatedSelectionPoints(selection);
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const point of points) {
    if (!isPointInsideGrid(point, canvasBounds)) {
      continue;
    }
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return null;
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

/**
 * Checks whether a grid coordinate lies inside the translated selection mask.
 */
export function isPointInSelection(
  selection: PixelSelection,
  point: GridPoint,
): boolean {
  const targetX = Math.trunc(point.x) - selection.offsetX;
  const targetY = Math.trunc(point.y) - selection.offsetY;

  for (const basePoint of selection.basePoints) {
    if (basePoint.x === targetX && basePoint.y === targetY) {
      return true;
    }
  }
  return false;
}

/**
 * Lifts pixels inside the selection off `buffer` so they can be dragged or nudged freely.
 * When `duplicate` is `true` (`Alt+Drag`), the original pixels remain intact on `baseLayerBuffer`.
 */
export function liftSelectionPixels(
  buffer: PixelBuffer,
  selection: PixelSelection,
  duplicate: boolean = false,
): PixelSelection {
  if (selection.floatingPixels !== null) {
    return selection;
  }

  const currentPoints = getTranslatedSelectionPoints(selection);
  const floatingPixels: PixelColor[] = currentPoints.map((point) =>
    getPixel(buffer, point.x, point.y),
  );

  const baseLayerBuffer = duplicate
    ? clonePixelBuffer(buffer)
    : drawPixelPoints(buffer, currentPoints, null).buffer;

  return {
    shape: selection.shape,
    basePoints: currentPoints,
    offsetX: 0,
    offsetY: 0,
    floatingPixels,
    baseLayerBuffer,
  };
}

/**
 * Translates a selection (and its lifted floating pixels, if any) by `(deltaX, deltaY)`.
 */
export function translateSelection(
  selection: PixelSelection,
  deltaX: number,
  deltaY: number,
): PixelSelection {
  const dx = Math.trunc(deltaX);
  const dy = Math.trunc(deltaY);
  if (dx === 0 && dy === 0) {
    return selection;
  }

  return {
    ...selection,
    offsetX: selection.offsetX + dx,
    offsetY: selection.offsetY + dy,
  };
}

/**
 * Stamps lifted floating pixels back onto the base layer buffer at the current offset.
 * Transparent floating pixels leave underlying pixels intact.
 */
export function commitSelectionToBuffer(
  originalBuffer: PixelBuffer,
  selection: PixelSelection,
): SelectionMutationResult {
  if (selection.floatingPixels === null) {
    return { buffer: originalBuffer, changed: false };
  }

  const baseBuffer = selection.baseLayerBuffer ?? originalBuffer;
  const nextPixels = [...baseBuffer.pixels];

  for (let i = 0; i < selection.basePoints.length; i += 1) {
    const color = selection.floatingPixels[i];
    if (!color) {
      continue;
    }

    const basePoint = selection.basePoints[i];
    if (!basePoint) {
      continue;
    }

    const targetX = basePoint.x + selection.offsetX;
    const targetY = basePoint.y + selection.offsetY;
    if (!isWithinBounds(baseBuffer, targetX, targetY)) {
      continue;
    }

    nextPixels[getPixelIndex(baseBuffer, targetX, targetY)] = color;
  }

  const resultBuffer: PixelBuffer = {
    width: baseBuffer.width,
    height: baseBuffer.height,
    pixels: nextPixels,
  };

  if (arePixelBuffersEqual(originalBuffer, resultBuffer)) {
    return { buffer: originalBuffer, changed: false };
  }

  return { buffer: resultBuffer, changed: true };
}

/**
 * Deletes all pixels inside the selection region from `originalBuffer`.
 */
export function deleteSelectionFromBuffer(
  originalBuffer: PixelBuffer,
  selection: PixelSelection,
): SelectionMutationResult {
  if (selection.floatingPixels !== null && selection.baseLayerBuffer !== null) {
    if (arePixelBuffersEqual(originalBuffer, selection.baseLayerBuffer)) {
      return { buffer: originalBuffer, changed: false };
    }
    return { buffer: clonePixelBuffer(selection.baseLayerBuffer), changed: true };
  }

  const currentPoints = getTranslatedSelectionPoints(selection);
  return drawPixelPoints(originalBuffer, currentPoints, null);
}
