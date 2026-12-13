/**
 * Pure TypeScript pixel transformation engine supporting:
 * - Horizontal Flip (`flip-h`)
 * - Vertical Flip (`flip-v`)
 * - 90-degree Clockwise Rotation (`rotate-cw`)
 * - 90-degree Counter-Clockwise Rotation (`rotate-ccw`)
 *
 * Works cleanly on both full `PixelBuffer` layers and active `PixelSelection` masks
 * (lifting static selections into floating selections for non-destructive positioning).
 */

import type {
  GridPoint,
  PixelBuffer,
  PixelColor,
  PixelSelection,
  TransformAction,
} from '../types';
import {
  arePixelBuffersEqual,
  getPixelIndex,
  isWithinBounds,
} from './pixelBuffer';
import {
  getTranslatedSelectionPoints,
  liftSelectionPixels,
} from './selection';

export interface BufferTransformResult {
  buffer: PixelBuffer;
  changed: boolean;
}

/**
 * Maps a local coordinate `(lx, ly)` inside a `(width x height)` bounding box
 * according to `action`, returning a coordinate in the transformed box.
 */
function mapLocalPoint(
  lx: number,
  ly: number,
  width: number,
  height: number,
  action: TransformAction,
): GridPoint {
  switch (action) {
    case 'flip-h':
      return { x: width - 1 - lx, y: ly };
    case 'flip-v':
      return { x: lx, y: height - 1 - ly };
    case 'rotate-cw':
      return { x: height - 1 - ly, y: lx };
    case 'rotate-ccw':
      return { x: ly, y: width - 1 - lx };
  }
}

/**
 * Computes the origin offset shift for a rotation so rectangular regions rotate
 * symmetrically around their center without cumulative rounding drift.
 */
function getRotationOriginOffset(
  width: number,
  height: number,
  action: TransformAction,
): GridPoint {
  if (action === 'flip-h' || action === 'flip-v') {
    return { x: 0, y: 0 };
  }
  return {
    x: Math.trunc((width - height) / 2),
    y: Math.trunc((height - width) / 2),
  };
}

/**
 * Transforms an entire `PixelBuffer` in-place (preserving canvas dimensions).
 * Square canvases rotate losslessly; non-square canvases rotate around the canvas center
 * and clip any rotated pixels that fall outside `[0..width-1, 0..height-1]`.
 */
export function transformPixelBuffer(
  buffer: PixelBuffer,
  action: TransformAction,
): BufferTransformResult {
  const { width, height, pixels } = buffer;
  const nextPixels = new Array<PixelColor>(width * height).fill(null);
  const originOffset = getRotationOriginOffset(width, height, action);

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x += 1) {
      const color = pixels[rowOffset + x];
      if (!color) {
        continue;
      }

      const mapped = mapLocalPoint(x, y, width, height, action);
      const targetX = mapped.x + originOffset.x;
      const targetY = mapped.y + originOffset.y;
      if (!isWithinBounds(buffer, targetX, targetY)) {
        continue;
      }

      nextPixels[getPixelIndex(buffer, targetX, targetY)] = color;
    }
  }

  const nextBuffer: PixelBuffer = {
    width,
    height,
    pixels: nextPixels,
  };

  if (arePixelBuffersEqual(buffer, nextBuffer)) {
    return { buffer, changed: false };
  }

  return { buffer: nextBuffer, changed: true };
}

/**
 * Transforms an active `PixelSelection` around its bounding box center.
 * If the selection has not been lifted yet, lifts its pixels off `layerBuffer` first
 * so the transformed result remains floating and editable before committing.
 */
export function transformSelection(
  layerBuffer: PixelBuffer,
  selection: PixelSelection,
  action: TransformAction,
): PixelSelection {
  const lifted = liftSelectionPixels(layerBuffer, selection, false);
  const currentPoints = getTranslatedSelectionPoints(lifted);
  if (currentPoints.length === 0) {
    return lifted;
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const point of currentPoints) {
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }

  const boxWidth = maxX - minX + 1;
  const boxHeight = maxY - minY + 1;
  const originOffset = getRotationOriginOffset(boxWidth, boxHeight, action);
  const nextOriginX = minX + originOffset.x;
  const nextOriginY = minY + originOffset.y;

  const transformedPoints: GridPoint[] = currentPoints.map((point) => {
    const mapped = mapLocalPoint(
      point.x - minX,
      point.y - minY,
      boxWidth,
      boxHeight,
      action,
    );
    return {
      x: nextOriginX + mapped.x,
      y: nextOriginY + mapped.y,
    };
  });

  return {
    shape: lifted.shape,
    basePoints: transformedPoints,
    offsetX: 0,
    offsetY: 0,
    floatingPixels: lifted.floatingPixels ? [...lifted.floatingPixels] : null,
    baseLayerBuffer: lifted.baseLayerBuffer,
  };
}

/**
 * Cyclically shifts all pixels in `buffer` by `(deltaX, deltaY)` with wrap-around
 * (pixels pushed past one edge reappear on the opposite edge).
 * Ideal for bringing tile boundaries into the center of the canvas for seamless editing.
 */
export function wrapOffsetPixelBuffer(
  buffer: PixelBuffer,
  deltaX: number,
  deltaY: number,
): BufferTransformResult {
  const { width, height, pixels } = buffer;
  if (width <= 0 || height <= 0) {
    return { buffer, changed: false };
  }

  const shiftX = ((Math.trunc(deltaX) % width) + width) % width;
  const shiftY = ((Math.trunc(deltaY) % height) + height) % height;
  if (shiftX === 0 && shiftY === 0) {
    return { buffer, changed: false };
  }

  const nextPixels = new Array<PixelColor>(width * height).fill(null);

  for (let y = 0; y < height; y += 1) {
    const srcRowOffset = y * width;
    const dstY = (y + shiftY) % height;
    const dstRowOffset = dstY * width;

    for (let x = 0; x < width; x += 1) {
      const color = pixels[srcRowOffset + x];
      if (!color) {
        continue;
      }
      const dstX = (x + shiftX) % width;
      nextPixels[dstRowOffset + dstX] = color;
    }
  }

  const nextBuffer: PixelBuffer = {
    width,
    height,
    pixels: nextPixels,
  };

  if (arePixelBuffersEqual(buffer, nextBuffer)) {
    return { buffer, changed: false };
  }

  return { buffer: nextBuffer, changed: true };
}
