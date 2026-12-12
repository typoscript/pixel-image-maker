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
