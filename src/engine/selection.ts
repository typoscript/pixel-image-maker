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
