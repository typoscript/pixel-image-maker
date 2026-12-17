/**
 * Pure TypeScript pixel-art Free Transform engine supporting:
 * - Crisp Nearest-Neighbor scaling (`scaleX`, `scaleY`)
 * - Xenowhirl-style RotSprite arbitrary-angle rotation (3x Scale2x / EPX -> 8x upscale -> inverse sample)
 * - Direct Nearest-Neighbor arbitrary-angle rotation for comparison / retro styling
 * - Exact lossless orthogonal fast paths at 0 / 90 / 180 / 270 degrees
 * - Non-destructive `PixelSelection` transform state so repeated drags never degrade pixels
 * - Interactive bounding-box scale & rotation handle math
 *
 * Zero React dependencies.
 */

import type {
  FreeTransformAlgorithm,
  GridPoint,
  PixelBuffer,
  PixelColor,
  PixelSelection,
  SelectionHandleId,
  SelectionTransformSource,
  SelectionTransformState,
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

/** Minimum scale multiplier (`10%`, output dimension always clamped to >= 1px). */
export const MIN_TRANSFORM_SCALE = 0.1;

/** Maximum scale multiplier (`400%`). */
export const MAX_TRANSFORM_SCALE = 4;

/** Maximum single-axis pixel dimension produced by free transform to protect performance. */
export const MAX_TRANSFORM_DIMENSION = 200;

/** Angle snap increment (in degrees) when holding Shift while rotating. */
export const ROTATE_SNAP_STEP_DEG = 15;

/** Number of Scale2x (EPX) passes used by RotSprite (`2^3 = 8x`). */
const ROTSPRITE_UPSCALE_FACTOR = 8;

const EPSILON = 1e-6;

export interface FreeTransformParams {
  scaleX: number;
  scaleY: number;
  angleDeg: number;
  algorithm: FreeTransformAlgorithm;
}

export interface GridTransformOutput {
  width: number;
  height: number;
  pixels: PixelColor[];
  mask: Uint8Array;
}

export interface UnclippedBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface BufferFreeTransformResult {
  buffer: PixelBuffer;
  changed: boolean;
}

export interface HandleScaleResult {
  scaleX: number;
  scaleY: number;
  centerX: number;
  centerY: number;
  targetWidth: number;
  targetHeight: number;
}

/**
 * Normalizes any degree angle into the canonical range `(-180, 180]`.
 */
export function normalizeAngleDegrees(angleDeg: number): number {
  if (!Number.isFinite(angleDeg)) {
    return 0;
  }
  let normalized = ((angleDeg + 180) % 360 + 360) % 360 - 180;
  if (Math.abs(normalized + 180) < EPSILON) {
    normalized = 180;
  }
  return Math.abs(normalized) < EPSILON ? 0 : normalized;
}

/**
 * Clamps a scale factor to `[MIN_TRANSFORM_SCALE, MAX_TRANSFORM_SCALE]`.
 */
export function clampTransformScale(scale: number): number {
  if (!Number.isFinite(scale)) {
    return 1;
  }
  return Math.max(MIN_TRANSFORM_SCALE, Math.min(MAX_TRANSFORM_SCALE, scale));
}

/**
 * Computes the unclipped integer bounding box of a list of grid points,
 * or `null` if the list is empty.
 */
export function getPointsBounds(points: readonly GridPoint[]): UnclippedBounds | null {
  if (points.length === 0) {
    return null;
  }

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const point of points) {
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

/**
 * Computes the unclipped integer bounding box of a `PixelSelection` at its current offset.
 */
export function getUnclippedSelectionBounds(
  selection: PixelSelection,
): UnclippedBounds | null {
  return getPointsBounds(getTranslatedSelectionPoints(selection));
}

/**
 * Performs a single 2x Scale2x (EPX / AdvMAME2x) upscaling pass on a palette-indexed grid.
 * Out-of-bounds neighbors are treated as `0` (transparent) so sprite silhouettes bevel cleanly
 * without smearing outward.
 */
export function upscale2xEPXIndices(
  indices: Int32Array,
  width: number,
  height: number,
): Int32Array {
  const outWidth = width * 2;
  const outHeight = height * 2;
  const out = new Int32Array(outWidth * outHeight);

  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    const outRow0 = y * 2 * outWidth;
    const outRow1 = outRow0 + outWidth;

    for (let x = 0; x < width; x += 1) {
      const p = indices[row + x] ?? 0;
      const a = y > 0 ? (indices[row - width + x] ?? 0) : 0; // Top
      const d = y + 1 < height ? (indices[row + width + x] ?? 0) : 0; // Bottom
      const c = x > 0 ? (indices[row + x - 1] ?? 0) : 0; // Left
      const b = x + 1 < width ? (indices[row + x + 1] ?? 0) : 0; // Right

      const outX = x * 2;
      out[outRow0 + outX] = c === a && c !== d && a !== b ? a : p;
      out[outRow0 + outX + 1] = a === b && a !== c && b !== d ? b : p;
      out[outRow1 + outX] = d === c && d !== b && c !== a ? c : p;
      out[outRow1 + outX + 1] = b === d && b !== a && d !== c ? d : p;
    }
  }

  return out;
}

/**
 * Performs a single 2x Scale2x (EPX) upscaling pass on a binary selection mask (`0 | 1`).
 */
export function upscale2xEPXMask(
  mask: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  const outWidth = width * 2;
  const outHeight = height * 2;
  const out = new Uint8Array(outWidth * outHeight);

  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    const outRow0 = y * 2 * outWidth;
    const outRow1 = outRow0 + outWidth;

    for (let x = 0; x < width; x += 1) {
      const p = mask[row + x] ?? 0;
      const a = y > 0 ? (mask[row - width + x] ?? 0) : 0;
      const d = y + 1 < height ? (mask[row + width + x] ?? 0) : 0;
      const c = x > 0 ? (mask[row + x - 1] ?? 0) : 0;
      const b = x + 1 < width ? (mask[row + x + 1] ?? 0) : 0;

      const outX = x * 2;
      out[outRow0 + outX] = c === a && c !== d && a !== b ? a : p;
      out[outRow0 + outX + 1] = a === b && a !== c && b !== d ? b : p;
      out[outRow1 + outX] = d === c && d !== b && c !== a ? c : p;
      out[outRow1 + outX + 1] = b === d && b !== a && d !== c ? d : p;
    }
  }

  return out;
}

/**
 * Lazily computes and caches the 8x Scale2x (EPX) representation on `source`
 * so live rotation drags run in sub-millisecond time even on 100x100 selections.
 */
function ensureRotSpriteCache(source: SelectionTransformSource): {
  palette: readonly PixelColor[];
  indices: Int32Array;
  mask: Uint8Array;
  upWidth: number;
  upHeight: number;
} {
  const upWidth = source.width * ROTSPRITE_UPSCALE_FACTOR;
  const upHeight = source.height * ROTSPRITE_UPSCALE_FACTOR;

  if (
    source.cachedRotSpritePalette &&
    source.cachedRotSpriteIndices &&
    source.cachedRotSpriteMask
  ) {
    return {
      palette: source.cachedRotSpritePalette,
      indices: source.cachedRotSpriteIndices,
      mask: source.cachedRotSpriteMask,
      upWidth,
      upHeight,
    };
  }

  const palette: PixelColor[] = [null];
  const colorToIndex = new Map<string, number>();
  const baseIndices = new Int32Array(source.width * source.height);

  for (let i = 0; i < source.pixels.length; i += 1) {
    const color = source.pixels[i];
    if (!color) {
      baseIndices[i] = 0;
      continue;
    }
    let idx = colorToIndex.get(color);
    if (idx === undefined) {
      idx = palette.length;
      palette.push(color);
      colorToIndex.set(color, idx);
    }
    baseIndices[i] = idx;
  }

  let currentIndices: Int32Array = baseIndices;
  let currentMask: Uint8Array = source.mask;
  let currentW = source.width;
  let currentH = source.height;

  for (let pass = 0; pass < 3; pass += 1) {
    currentIndices = upscale2xEPXIndices(currentIndices, currentW, currentH);
    currentMask = upscale2xEPXMask(currentMask, currentW, currentH);
    currentW *= 2;
    currentH *= 2;
  }

  source.cachedRotSpritePalette = palette;
  source.cachedRotSpriteIndices = currentIndices;
  source.cachedRotSpriteMask = currentMask;

  return {
    palette,
    indices: currentIndices,
    mask: currentMask,
    upWidth,
    upHeight,
  };
}

/**
 * Detects whether an angle is an exact multiple of 90 degrees (`0`, `1` = 90° CW, `2` = 180°, `3` = 270° CW / -90°).
 */
function getOrthogonalQuarterTurns(angleDeg: number): 0 | 1 | 2 | 3 | null {
  const norm = normalizeAngleDegrees(angleDeg);
  if (Math.abs(norm) < EPSILON) return 0;
  if (Math.abs(norm - 90) < EPSILON) return 1;
  if (Math.abs(Math.abs(norm) - 180) < EPSILON) return 2;
  if (Math.abs(norm + 90) < EPSILON) return 3;
  return null;
}

/**
 * Scales a `SelectionTransformSource` using crisp Nearest-Neighbor resampling.
 */
function scaleSourceNearest(
  source: SelectionTransformSource,
  targetWidth: number,
  targetHeight: number,
): GridTransformOutput {
  const outPixels = new Array<PixelColor>(targetWidth * targetHeight).fill(null);
  const outMask = new Uint8Array(targetWidth * targetHeight);

  for (let dy = 0; dy < targetHeight; dy += 1) {
    const sy = Math.min(
      source.height - 1,
      Math.max(0, Math.floor(((dy + 0.5) * source.height) / targetHeight)),
    );
    const srcRow = sy * source.width;
    const dstRow = dy * targetWidth;

    for (let dx = 0; dx < targetWidth; dx += 1) {
      const sx = Math.min(
        source.width - 1,
        Math.max(0, Math.floor(((dx + 0.5) * source.width) / targetWidth)),
      );
      const srcIdx = srcRow + sx;
      const dstIdx = dstRow + dx;
      outMask[dstIdx] = source.mask[srcIdx] ?? 0;
      outPixels[dstIdx] = source.pixels[srcIdx] ?? null;
    }
  }

  return {
    width: targetWidth,
    height: targetHeight,
    pixels: outPixels,
    mask: outMask,
  };
}

/**
 * Rotates a grid by an exact orthogonal multiple of 90 degrees clockwise losslessly.
 */
function rotateGridOrthogonal(
  grid: GridTransformOutput,
  quarterTurns: 0 | 1 | 2 | 3,
): GridTransformOutput {
  if (quarterTurns === 0) {
    return grid;
  }

  const { width, height, pixels, mask } = grid;
  const swapAxes = quarterTurns === 1 || quarterTurns === 3;
  const outWidth = swapAxes ? height : width;
  const outHeight = swapAxes ? width : height;
  const outPixels = new Array<PixelColor>(outWidth * outHeight).fill(null);
  const outMask = new Uint8Array(outWidth * outHeight);

  for (let y = 0; y < height; y += 1) {
    const srcRow = y * width;
    for (let x = 0; x < width; x += 1) {
      let tx: number;
      let ty: number;
      if (quarterTurns === 1) {
        tx = height - 1 - y;
        ty = x;
      } else if (quarterTurns === 2) {
        tx = width - 1 - x;
        ty = height - 1 - y;
      } else {
        tx = y;
        ty = width - 1 - x;
      }

      const srcIdx = srcRow + x;
      const dstIdx = ty * outWidth + tx;
      outPixels[dstIdx] = pixels[srcIdx] ?? null;
      outMask[dstIdx] = mask[srcIdx] ?? 0;
    }
  }

  return {
    width: outWidth,
    height: outHeight,
    pixels: outPixels,
    mask: outMask,
  };
}

/**
 * Applies pixel-art scaling (`scaleX`, `scaleY`) and arbitrary-angle rotation (`angleDeg`)
 * to a `SelectionTransformSource` using either `'rotsprite'` (8x Scale2x EPX) or `'nearest'`.
 */
export function applyFreeTransformToGrid(
  source: SelectionTransformSource,
  params: FreeTransformParams,
): GridTransformOutput {
  const safeScaleX = clampTransformScale(params.scaleX);
  const safeScaleY = clampTransformScale(params.scaleY);
  const scaledW = Math.max(
    1,
    Math.min(MAX_TRANSFORM_DIMENSION, Math.round(source.width * safeScaleX)),
  );
  const scaledH = Math.max(
    1,
    Math.min(MAX_TRANSFORM_DIMENSION, Math.round(source.height * safeScaleY)),
  );

  const quarterTurns = getOrthogonalQuarterTurns(params.angleDeg);
  if (quarterTurns !== null) {
    const scaled =
      scaledW === source.width && scaledH === source.height
        ? {
            width: source.width,
            height: source.height,
            pixels: [...source.pixels],
            mask: new Uint8Array(source.mask),
          }
        : scaleSourceNearest(source, scaledW, scaledH);
    return rotateGridOrthogonal(scaled, quarterTurns);
  }

  const normalizedDeg = normalizeAngleDegrees(params.angleDeg);
  const radians = (normalizedDeg * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const absCos = Math.abs(cos);
  const absSin = Math.abs(sin);

  const outWidth = Math.max(
    1,
    Math.min(MAX_TRANSFORM_DIMENSION, Math.ceil(scaledW * absCos + scaledH * absSin)),
  );
  const outHeight = Math.max(
    1,
    Math.min(MAX_TRANSFORM_DIMENSION, Math.ceil(scaledW * absSin + scaledH * absCos)),
  );

  const outPixels = new Array<PixelColor>(outWidth * outHeight).fill(null);
  const outMask = new Uint8Array(outWidth * outHeight);

  const halfOutW = outWidth / 2;
  const halfOutH = outHeight / 2;
  const halfScaledW = scaledW / 2;
  const halfScaledH = scaledH / 2;
  const invScaledWToSrc = source.width / scaledW;
  const invScaledHToSrc = source.height / scaledH;

  if (params.algorithm === 'rotsprite') {
    const cache = ensureRotSpriteCache(source);
    const { palette, indices, mask: upMask, upWidth, upHeight } = cache;
    const scaleToUpX = invScaledWToSrc * ROTSPRITE_UPSCALE_FACTOR;
    const scaleToUpY = invScaledHToSrc * ROTSPRITE_UPSCALE_FACTOR;

    for (let oy = 0; oy < outHeight; oy += 1) {
      const ry = oy + 0.5 - halfOutH;
      const dstRow = oy * outWidth;

      for (let ox = 0; ox < outWidth; ox += 1) {
        const rx = ox + 0.5 - halfOutW;
        // Inverse clockwise rotation (-theta)
        const sxScaled = rx * cos + ry * sin + halfScaledW;
        const syScaled = -rx * sin + ry * cos + halfScaledH;

        if (
          sxScaled < 0 ||
          sxScaled >= scaledW ||
          syScaled < 0 ||
          syScaled >= scaledH
        ) {
          continue;
        }

        const ux = Math.min(upWidth - 1, Math.max(0, Math.floor(sxScaled * scaleToUpX)));
        const uy = Math.min(upHeight - 1, Math.max(0, Math.floor(syScaled * scaleToUpY)));
        const upIdx = uy * upWidth + ux;
        const dstIdx = dstRow + ox;

        if (upMask[upIdx] === 1) {
          outMask[dstIdx] = 1;
          outPixels[dstIdx] = palette[indices[upIdx] ?? 0] ?? null;
        }
      }
    }
  } else {
    for (let oy = 0; oy < outHeight; oy += 1) {
      const ry = oy + 0.5 - halfOutH;
      const dstRow = oy * outWidth;

      for (let ox = 0; ox < outWidth; ox += 1) {
        const rx = ox + 0.5 - halfOutW;
        const sxScaled = rx * cos + ry * sin + halfScaledW;
        const syScaled = -rx * sin + ry * cos + halfScaledH;

        if (
          sxScaled < 0 ||
          sxScaled >= scaledW ||
          syScaled < 0 ||
          syScaled >= scaledH
        ) {
          continue;
        }

        const sx = Math.min(
          source.width - 1,
          Math.max(0, Math.floor(sxScaled * invScaledWToSrc)),
        );
        const sy = Math.min(
          source.height - 1,
          Math.max(0, Math.floor(syScaled * invScaledHToSrc)),
        );
        const srcIdx = sy * source.width + sx;
        const dstIdx = dstRow + ox;

        if (source.mask[srcIdx] === 1) {
          outMask[dstIdx] = 1;
          outPixels[dstIdx] = source.pixels[srcIdx] ?? null;
        }
      }
    }
  }

  return {
    width: outWidth,
    height: outHeight,
    pixels: outPixels,
    mask: outMask,
  };
}

/**
 * Extracts a tight `SelectionTransformSource` and its center coordinates from a lifted `PixelSelection`.
 */
export function extractSelectionTransformSource(
  liftedSelection: PixelSelection,
): { source: SelectionTransformSource; centerX: number; centerY: number } | null {
  const points = getTranslatedSelectionPoints(liftedSelection);
  const bounds = getPointsBounds(points);
  if (!bounds) {
    return null;
  }

  const pixels = new Array<PixelColor>(bounds.width * bounds.height).fill(null);
  const mask = new Uint8Array(bounds.width * bounds.height);

  for (let i = 0; i < points.length; i += 1) {
    const point = points[i];
    if (!point) {
      continue;
    }
    const localX = point.x - bounds.minX;
    const localY = point.y - bounds.minY;
    const idx = localY * bounds.width + localX;
    mask[idx] = 1;
    pixels[idx] = liftedSelection.floatingPixels?.[i] ?? null;
  }

  return {
    source: {
      width: bounds.width,
      height: bounds.height,
      pixels,
      mask,
    },
    centerX: bounds.minX + bounds.width / 2,
    centerY: bounds.minY + bounds.height / 2,
  };
}

/**
 * Ensures `selection` is lifted and carries a non-destructive `SelectionTransformState`,
 * folding any pending drag `(offsetX, offsetY)` into `(centerX, centerY)`.
 */
export function ensureSelectionTransformState(
  layerBuffer: PixelBuffer,
  selection: PixelSelection,
  defaultAlgorithm: FreeTransformAlgorithm = 'rotsprite',
): { selection: PixelSelection; transform: SelectionTransformState } | null {
  const lifted = liftSelectionPixels(layerBuffer, selection, false);

  if (lifted.transform) {
    const foldedTransform: SelectionTransformState = {
      ...lifted.transform,
      centerX: lifted.transform.centerX + lifted.offsetX,
      centerY: lifted.transform.centerY + lifted.offsetY,
    };
    const foldedPoints = getTranslatedSelectionPoints(lifted);
    return {
      selection: {
        ...lifted,
        basePoints: foldedPoints,
        offsetX: 0,
        offsetY: 0,
        transform: foldedTransform,
      },
      transform: foldedTransform,
    };
  }

  const extracted = extractSelectionTransformSource(lifted);
  if (!extracted) {
    return null;
  }

  const transform: SelectionTransformState = {
    source: extracted.source,
    centerX: extracted.centerX,
    centerY: extracted.centerY,
    scaleX: 1,
    scaleY: 1,
    angleDeg: 0,
    algorithm: defaultAlgorithm,
  };

  return {
    selection: {
      ...lifted,
      transform,
    },
    transform,
  };
}

/**
 * Non-destructively scales and/or rotates an active `PixelSelection` around its transform center
 * (or an overridden `(centerX, centerY)`), preserving the pristine original pixels inside
 * `selection.transform.source` so repeated adjustments never accumulate distortion.
 */
export function applyFreeTransformToSelection(
  layerBuffer: PixelBuffer,
  selection: PixelSelection,
  params: FreeTransformParams,
  overrideCenter?: { centerX: number; centerY: number },
): PixelSelection {
  const initialized = ensureSelectionTransformState(
    layerBuffer,
    selection,
    params.algorithm,
  );
  if (!initialized) {
    return selection;
  }

  const { selection: baseSelection, transform } = initialized;
  const nextScaleX = clampTransformScale(params.scaleX);
  const nextScaleY = clampTransformScale(params.scaleY);
  const nextAngleDeg = normalizeAngleDegrees(params.angleDeg);
  const nextCenterX = overrideCenter?.centerX ?? transform.centerX;
  const nextCenterY = overrideCenter?.centerY ?? transform.centerY;

  const transformedGrid = applyFreeTransformToGrid(transform.source, {
    scaleX: nextScaleX,
    scaleY: nextScaleY,
    angleDeg: nextAngleDeg,
    algorithm: params.algorithm,
  });

  const outOriginX = Math.round(nextCenterX - transformedGrid.width / 2);
  const outOriginY = Math.round(nextCenterY - transformedGrid.height / 2);

  const nextBasePoints: GridPoint[] = [];
  const nextFloatingPixels: PixelColor[] = [];

  for (let y = 0; y < transformedGrid.height; y += 1) {
    const row = y * transformedGrid.width;
    for (let x = 0; x < transformedGrid.width; x += 1) {
      const idx = row + x;
      if (transformedGrid.mask[idx] === 1) {
        nextBasePoints.push({ x: outOriginX + x, y: outOriginY + y });
        nextFloatingPixels.push(transformedGrid.pixels[idx] ?? null);
      }
    }
  }

  // Fallback: guarantee at least 1 pixel remains selectable even on extreme shrink
  if (nextBasePoints.length === 0) {
    nextBasePoints.push({
      x: Math.round(nextCenterX),
      y: Math.round(nextCenterY),
    });
    nextFloatingPixels.push(null);
  }

  const nextTransform: SelectionTransformState = {
    source: transform.source,
    centerX: nextCenterX,
    centerY: nextCenterY,
    scaleX: nextScaleX,
    scaleY: nextScaleY,
    angleDeg: nextAngleDeg,
    algorithm: params.algorithm,
  };

  return {
    shape: baseSelection.shape,
    basePoints: nextBasePoints,
    offsetX: 0,
    offsetY: 0,
    floatingPixels: nextFloatingPixels,
    baseLayerBuffer: baseSelection.baseLayerBuffer,
    transform: nextTransform,
  };
}

/**
 * Extracts a tight opaque bounding-box `SelectionTransformSource` from a full `PixelBuffer`
 * (or `null` if the buffer has no opaque pixels).
 */
export function extractBufferTransformSource(
  buffer: PixelBuffer,
): { source: SelectionTransformSource; centerX: number; centerY: number } | null {
  const { width, height, pixels } = buffer;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if (pixels[row + x] !== null) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  const srcW = maxX - minX + 1;
  const srcH = maxY - minY + 1;
  const srcPixels = new Array<PixelColor>(srcW * srcH).fill(null);
  const srcMask = new Uint8Array(srcW * srcH);

  for (let y = 0; y < srcH; y += 1) {
    const bufRow = (minY + y) * width;
    const dstRow = y * srcW;
    for (let x = 0; x < srcW; x += 1) {
      const color = pixels[bufRow + minX + x] ?? null;
      srcPixels[dstRow + x] = color;
      srcMask[dstRow + x] = 1;
    }
  }

  return {
    source: {
      width: srcW,
      height: srcH,
      pixels: srcPixels,
      mask: srcMask,
    },
    centerX: minX + srcW / 2,
    centerY: minY + srcH / 2,
  };
}

/**
 * Scales and/or rotates all opaque pixels in a `PixelBuffer` around their tight opaque center
 * using `'rotsprite'` or `'nearest'`, clipping pixels that extend outside the canvas bounds.
 */
export function applyFreeTransformToBuffer(
  buffer: PixelBuffer,
  params: FreeTransformParams,
  cachedSource?: { source: SelectionTransformSource; centerX: number; centerY: number } | null,
): BufferFreeTransformResult {
  const extracted =
    cachedSource !== undefined ? cachedSource : extractBufferTransformSource(buffer);
  if (!extracted) {
    return { buffer, changed: false };
  }

  const { source, centerX, centerY } = extracted;
  const transformed = applyFreeTransformToGrid(source, params);

  const outOriginX = Math.round(centerX - transformed.width / 2);
  const outOriginY = Math.round(centerY - transformed.height / 2);

  const nextPixels = new Array<PixelColor>(buffer.width * buffer.height).fill(null);

  for (let y = 0; y < transformed.height; y += 1) {
    const row = y * transformed.width;
    const targetY = outOriginY + y;
    if (targetY < 0 || targetY >= buffer.height) {
      continue;
    }
    for (let x = 0; x < transformed.width; x += 1) {
      const color = transformed.pixels[row + x];
      if (!color) {
        continue;
      }
      const targetX = outOriginX + x;
      if (!isWithinBounds(buffer, targetX, targetY)) {
        continue;
      }
      nextPixels[getPixelIndex(buffer, targetX, targetY)] = color;
    }
  }

  const nextBuffer: PixelBuffer = {
    width: buffer.width,
    height: buffer.height,
    pixels: nextPixels,
  };

  if (arePixelBuffersEqual(buffer, nextBuffer)) {
    return { buffer, changed: false };
  }

  return { buffer: nextBuffer, changed: true };
}

/**
 * Computes the next scale factors and center coordinates when dragging one of the 8
 * bounding-box resize handles (`nw`, `n`, `ne`, `e`, `se`, `s`, `sw`, `w`).
 *
 * - Default: anchors the opposite edge/corner in place.
 * - `fromCenter = true` (`Alt`): scales symmetrically around `startCenter`.
 * - `preserveAspect = true` (`Shift`): locks aspect ratio on corner handles.
 */
export function computeHandleScale(
  handle: Exclude<SelectionHandleId, 'rotate'>,
  startBounds: UnclippedBounds,
  startTransform: SelectionTransformState,
  pointerGridX: number,
  pointerGridY: number,
  preserveAspect: boolean,
  fromCenter: boolean,
): HandleScaleResult {
  const left = startBounds.minX;
  const right = startBounds.maxX + 1;
  const top = startBounds.minY;
  const bottom = startBounds.maxY + 1;
  const startBoxW = Math.max(1, startBounds.width);
  const startBoxH = Math.max(1, startBounds.height);
  const boxCenterX = (left + right) / 2;
  const boxCenterY = (top + bottom) / 2;

  const affectsWest = handle === 'nw' || handle === 'w' || handle === 'sw';
  const affectsEast = handle === 'ne' || handle === 'e' || handle === 'se';
  const affectsNorth = handle === 'nw' || handle === 'n' || handle === 'ne';
  const affectsSouth = handle === 'sw' || handle === 's' || handle === 'se';
  const isCorner = (affectsWest || affectsEast) && (affectsNorth || affectsSouth);

  let nextLeft = left;
  let nextRight = right;
  let nextTop = top;
  let nextBottom = bottom;

  if (fromCenter) {
    if (affectsWest || affectsEast) {
      const halfW = Math.max(0.5, Math.abs(pointerGridX - boxCenterX));
      nextLeft = boxCenterX - halfW;
      nextRight = boxCenterX + halfW;
    }
    if (affectsNorth || affectsSouth) {
      const halfH = Math.max(0.5, Math.abs(pointerGridY - boxCenterY));
      nextTop = boxCenterY - halfH;
      nextBottom = boxCenterY + halfH;
    }
  } else {
    if (affectsWest) {
      nextLeft = Math.min(right - 1, pointerGridX);
    } else if (affectsEast) {
      nextRight = Math.max(left + 1, pointerGridX);
    }

    if (affectsNorth) {
      nextTop = Math.min(bottom - 1, pointerGridY);
    } else if (affectsSouth) {
      nextBottom = Math.max(top + 1, pointerGridY);
    }
  }

  let nextBoxW = Math.max(1, nextRight - nextLeft);
  let nextBoxH = Math.max(1, nextBottom - nextTop);

  if (preserveAspect && isCorner) {
    const ratioX = nextBoxW / startBoxW;
    const ratioY = nextBoxH / startBoxH;
    const uniformRatio = Math.abs(ratioX - 1) >= Math.abs(ratioY - 1) ? ratioX : ratioY;
    nextBoxW = Math.max(1, startBoxW * uniformRatio);
    nextBoxH = Math.max(1, startBoxH * uniformRatio);

    if (fromCenter) {
      nextLeft = boxCenterX - nextBoxW / 2;
      nextRight = boxCenterX + nextBoxW / 2;
      nextTop = boxCenterY - nextBoxH / 2;
      nextBottom = boxCenterY + nextBoxH / 2;
    } else {
      if (affectsWest) {
        nextLeft = right - nextBoxW;
      } else {
        nextRight = left + nextBoxW;
      }
      if (affectsNorth) {
        nextTop = bottom - nextBoxH;
      } else {
        nextBottom = top + nextBoxH;
      }
    }
  }

  const ratioX = nextBoxW / startBoxW;
  const ratioY = nextBoxH / startBoxH;

  const rawScaleX = clampTransformScale(startTransform.scaleX * ratioX);
  const rawScaleY = clampTransformScale(startTransform.scaleY * ratioY);

  // Re-adjust center if scale clamping limited expansion on an anchored drag
  const effectiveRatioX = rawScaleX / startTransform.scaleX;
  const effectiveRatioY = rawScaleY / startTransform.scaleY;
  const clampedBoxW = startBoxW * effectiveRatioX;
  const clampedBoxH = startBoxH * effectiveRatioY;

  let nextBoxCenterX = boxCenterX;
  let nextBoxCenterY = boxCenterY;

  if (!fromCenter) {
    if (affectsWest) {
      nextBoxCenterX = right - clampedBoxW / 2;
    } else if (affectsEast) {
      nextBoxCenterX = left + clampedBoxW / 2;
    }

    if (affectsNorth) {
      nextBoxCenterY = bottom - clampedBoxH / 2;
    } else if (affectsSouth) {
      nextBoxCenterY = top + clampedBoxH / 2;
    }
  }

  const deltaCenterX = nextBoxCenterX - boxCenterX;
  const deltaCenterY = nextBoxCenterY - boxCenterY;

  const targetWidth = Math.max(
    1,
    Math.min(MAX_TRANSFORM_DIMENSION, Math.round(startTransform.source.width * rawScaleX)),
  );
  const targetHeight = Math.max(
    1,
    Math.min(MAX_TRANSFORM_DIMENSION, Math.round(startTransform.source.height * rawScaleY)),
  );

  return {
    scaleX: rawScaleX,
    scaleY: rawScaleY,
    centerX: startTransform.centerX + deltaCenterX,
    centerY: startTransform.centerY + deltaCenterY,
    targetWidth,
    targetHeight,
  };
}

/**
 * Computes a clockwise rotation angle (in degrees) from a pointer drag around `(centerX, centerY)`.
 * When `snapToStep` (`Shift`) is true, snaps to `ROTATE_SNAP_STEP_DEG` (15-degree) increments.
 */
export function computeHandleRotationAngle(
  centerX: number,
  centerY: number,
  startPointerX: number,
  startPointerY: number,
  currentPointerX: number,
  currentPointerY: number,
  startAngleDeg: number,
  snapToStep: boolean,
): number {
  const startRad = Math.atan2(startPointerY - centerY, startPointerX - centerX);
  const currentRad = Math.atan2(currentPointerY - centerY, currentPointerX - centerX);
  const deltaDeg = ((currentRad - startRad) * 180) / Math.PI;
  const rawAngle = startAngleDeg + deltaDeg;
  const snapped = snapToStep
    ? Math.round(rawAngle / ROTATE_SNAP_STEP_DEG) * ROTATE_SNAP_STEP_DEG
    : Math.round(rawAngle);
  return normalizeAngleDegrees(snapped);
}
