/**
 * Pure TypeScript ordered Bayer dithering (`2x2` & `4x4`) and Pixel Dither Gradient engine.
 * Zero React dependencies; safe and fast up to `100x100` grids.
 */

import type {
  DitherPattern,
  GradientDitherMatrix,
  GradientType,
  GridPoint,
  HexColor,
  PixelBuffer,
  PixelColor,
} from '../types';
import { parseHexRgb, rgbToHex } from './colorUtils';
import { constrainShapeEndPoint } from './shapeTools';

/** Classic 2x2 Bayer ordered threshold matrix (4 levels: 0..3). */
const BAYER_2X2: readonly (readonly number[])[] = [
  [0, 2],
  [3, 1],
];

/** Classic 4x4 Bayer ordered threshold matrix (16 levels: 0..15). */
const BAYER_4X4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const DITHER_PATTERN_CYCLE: readonly DitherPattern[] = [
  'bayer2x2',
  'bayer4x4-25',
  'bayer4x4-50',
  'bayer4x4-75',
];

export interface PixelGradientOptions {
  startColor: HexColor;
  /** Target end color, or `null` to fade into transparency (leaving underlying pixels intact). */
  endColor: HexColor | null;
  gradientType: GradientType;
  ditherMatrix: GradientDitherMatrix;
  constrainAngle?: boolean;
  alphaLock?: boolean;
}

export interface PixelGradientResult {
  buffer: PixelBuffer;
  changed: boolean;
}

function positiveMod(value: number, mod: number): number {
  const truncated = Math.trunc(value);
  return ((truncated % mod) + mod) % mod;
}

/**
 * Cycles through available brush dither patterns:
 * `bayer2x2 -> bayer4x4-25 -> bayer4x4-50 -> bayer4x4-75 -> bayer2x2`.
 */
export function getNextDitherPattern(current: DitherPattern): DitherPattern {
  const index = DITHER_PATTERN_CYCLE.indexOf(current);
  return DITHER_PATTERN_CYCLE[(index + 1) % DITHER_PATTERN_CYCLE.length] ?? 'bayer2x2';
}

/**
 * Returns the raw integer Bayer threshold value at `(x, y)`:
 * - `bayer2x2`: `0..3`
 * - `bayer4x4`: `0..15`
 */
export function getBayerMatrixValue(
  x: number,
  y: number,
  matrix: 'bayer2x2' | 'bayer4x4',
): number {
  if (matrix === 'bayer2x2') {
    const row = BAYER_2X2[positiveMod(y, 2)]!;
    return row[positiveMod(x, 2)]!;
  }
  const row = BAYER_4X4[positiveMod(y, 4)]!;
  return row[positiveMod(x, 4)]!;
}

/**
 * Returns the normalized ordered Bayer threshold strictly inside `(0, 1)` so that
 * `t = 0` always selects pure start color and `t = 1` always selects pure end color.
 */
export function getBayerThreshold(
  x: number,
  y: number,
  matrix: 'bayer2x2' | 'bayer4x4',
): number {
  const raw = getBayerMatrixValue(x, y, matrix);
  const divisor = matrix === 'bayer2x2' ? 4 : 16;
  return (raw + 0.5) / divisor;
}

/**
 * Returns `true` when `(x, y)` lies on the active ordered dither lattice.
 * - `bayer2x2` (default): 50% checkerboard (`(x + y) % 2 === 0`)
 * - `bayer4x4-25`: 25% light 4x4 Bayer stipple (`value < 4`)
 * - `bayer4x4-50`: 50% medium 4x4 Bayer pattern (`value < 8`)
 * - `bayer4x4-75`: 75% dense 4x4 Bayer pattern (`value < 12`)
 */
export function isDitherCell(
  x: number,
  y: number,
  pattern: DitherPattern = 'bayer2x2',
): boolean {
  switch (pattern) {
    case 'bayer4x4-25':
      return getBayerMatrixValue(x, y, 'bayer4x4') < 4;
    case 'bayer4x4-50':
      return getBayerMatrixValue(x, y, 'bayer4x4') < 8;
    case 'bayer4x4-75':
      return getBayerMatrixValue(x, y, 'bayer4x4') < 12;
    case 'bayer2x2':
    default:
      return ((Math.trunc(x) + Math.trunc(y)) & 1) === 0;
  }
}

/**
 * Computes a crisp pixel-art gradient (Linear or Radial) across `buffer` between
 * `start` and `end`, using ordered `4x4` / `2x2` Bayer dithering or smooth RGB blending.
 * Respects `alphaLock` (painting only over existing opaque pixels when enabled) and
 * `endColor === null` (fading foreground color over existing pixels without erasing).
 */
export function applyDitherGradient(
  buffer: PixelBuffer,
  start: GridPoint,
  end: GridPoint,
  options: PixelGradientOptions,
): PixelGradientResult {
  const {
    startColor,
    endColor,
    gradientType,
    ditherMatrix,
    constrainAngle = false,
    alphaLock = false,
  } = options;

  const sx = Math.trunc(start.x);
  const sy = Math.trunc(start.y);
  const effectiveEnd = constrainAngle
    ? constrainShapeEndPoint({ x: sx, y: sy }, end, 'line')
    : { x: Math.trunc(end.x), y: Math.trunc(end.y) };
  const ex = effectiveEnd.x;
  const ey = effectiveEnd.y;

  const vx = ex - sx;
  const vy = ey - sy;
  const lengthSq = vx * vx + vy * vy;
  const radius = Math.hypot(vx, vy);

  const [startR, startG, startB] =
    ditherMatrix === 'none' && endColor ? parseHexRgb(startColor) : [0, 0, 0];
  const [endR, endG, endB] =
    ditherMatrix === 'none' && endColor ? parseHexRgb(endColor) : [0, 0, 0];

  const { width, height, pixels } = buffer;
  const nextPixels: PixelColor[] = [...pixels];
  let changed = false;

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width;
    const dy = y - sy;
    for (let x = 0; x < width; x += 1) {
      const idx = rowOffset + x;
      const existing = pixels[idx] ?? null;
      if (alphaLock && existing === null) {
        continue;
      }

      const dx = x - sx;
      let t = 0;
      if (gradientType === 'radial') {
        t = radius > 0 ? Math.min(1, Math.hypot(dx, dy) / radius) : 0;
      } else if (lengthSq > 0) {
        t = Math.max(0, Math.min(1, (dx * vx + dy * vy) / lengthSq));
      }

      let nextColor: PixelColor;
      if (ditherMatrix === 'none') {
        if (endColor) {
          nextColor = rgbToHex(
            startR + (endR - startR) * t,
            startG + (endG - startG) * t,
            startB + (endB - startB) * t,
          );
        } else {
          nextColor = t < 0.5 ? startColor : existing;
        }
      } else {
        const threshold = getBayerThreshold(x, y, ditherMatrix);
        if (t < threshold) {
          nextColor = startColor;
        } else {
          nextColor = endColor !== null ? endColor : existing;
        }
      }

      if (nextColor !== existing) {
        nextPixels[idx] = nextColor;
        changed = true;
      }
    }
  }

  return {
    buffer: changed ? { width, height, pixels: nextPixels } : buffer,
    changed,
  };
}
