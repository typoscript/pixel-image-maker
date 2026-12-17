/**
 * Pure TypeScript pixel shading engine supporting Lighten / Darken strokes
 * with optional pixel-art Hue Shifting (warmer highlights toward yellow,
 * cooler shadows toward indigo/violet) and per-stroke single-pass tracking.
 */

import type {
  BrushShape,
  DitherPattern,
  GridPoint,
  HexColor,
  PixelBuffer,
  PixelColor,
  ShadeMode,
  SymmetryMode,
} from '../types';
import { hexToHsl, hslToHex } from './colorUtils';
import { expandPointsWithBrush, isDitherCell } from './drawingTools';
import { getPixelIndex, isWithinBounds } from './pixelBuffer';
import { getBresenhamLinePoints } from './shapeTools';
import { expandPointsWithSymmetry } from './symmetry';

export interface ShadeOptions {
  mode: ShadeMode;
  /** Lightness step per pass in percentage points (`2..25`, defaults to `8`). */
  strength?: number;
  /** Shift chromatic hues subtly toward yellow on highlights and indigo on shadows. */
  hueShift?: boolean;
}

export interface ShadeStrokeResult {
  buffer: PixelBuffer;
  changed: boolean;
}

const DEFAULT_SHADE_STRENGTH = 8;
const HIGHLIGHT_TARGET_HUE = 60; // Warm yellow
const SHADOW_TARGET_HUE = 240; // Cool indigo/blue

function shiftHueToward(currentHue: number, targetHue: number, maxStep: number): number {
  const diff = ((targetHue - currentHue + 540) % 360) - 180;
  if (diff === 0) {
    return currentHue;
  }
  if (diff === -180) {
    // Prefer warm golden-brown for yellow shadows and cyan for blue highlights.
    return currentHue - maxStep;
  }
  const delta = Math.min(Math.abs(diff), maxStep) * Math.sign(diff);
  return currentHue + delta;
}

/**
 * Computes a single shaded step (Lighten or Darken) for an opaque `#RRGGBB` hex color.
 * Pure neutral grays (`saturation <= 5`) adjust lightness only so grays never gain unwanted tint.
 */
export function shadeHexColor(hex: HexColor, options: ShadeOptions): HexColor {
  const rawStrength = options.strength ?? DEFAULT_SHADE_STRENGTH;
  const strength = Number.isFinite(rawStrength)
    ? Math.max(2, Math.min(25, Math.round(rawStrength)))
    : DEFAULT_SHADE_STRENGTH;

  const hsl = hexToHsl(hex);
  const nextL =
    options.mode === 'lighten'
      ? Math.min(100, hsl.l + strength)
      : Math.max(0, hsl.l - strength);

  let nextH = hsl.h;
  let nextS = hsl.s;

  if (options.hueShift && hsl.s > 5) {
    const hueStep = Math.max(2, Math.round(strength * 0.9));
    const targetHue =
      options.mode === 'lighten' ? HIGHLIGHT_TARGET_HUE : SHADOW_TARGET_HUE;
    nextH = shiftHueToward(hsl.h, targetHue, hueStep);
    if (options.mode === 'darken') {
      // Gently preserve richness in shadows instead of washing out.
      nextS = Math.min(100, hsl.s + 2);
    }
  }

  return hslToHex(nextH, nextS, nextL);
}

/**
 * Applies a shading stroke segment between `start` and `end` onto `buffer`,
 * shading only existing opaque pixels and skipping any flat pixel index already
 * present in `visitedIndices` so a single drag applies at most one shading step per pixel.
 */
export function shadeStrokeSegment(
  buffer: PixelBuffer,
  start: GridPoint,
  end: GridPoint,
  options: ShadeOptions,
  visitedIndices: Set<number>,
  symmetryMode: SymmetryMode = 'none',
  brushSize: number = 1,
  ditherMode: boolean = false,
  ditherPattern: DitherPattern = 'bayer2x2',
  brushShape: BrushShape = 'square',
): ShadeStrokeResult {
  const linePoints = getBresenhamLinePoints(start, end);
  const brushPoints = expandPointsWithBrush(linePoints, brushSize, brushShape);
  const effectivePoints =
    symmetryMode === 'none'
      ? brushPoints
      : expandPointsWithSymmetry(brushPoints, buffer, symmetryMode);

  let nextPixels: PixelColor[] | null = null;

  for (const point of effectivePoints) {
    if (!isWithinBounds(buffer, point.x, point.y)) {
      continue;
    }
    if (ditherMode && !isDitherCell(point.x, point.y, ditherPattern)) {
      continue;
    }

    const index = getPixelIndex(buffer, point.x, point.y);
    if (visitedIndices.has(index)) {
      continue;
    }

    const current = nextPixels ? nextPixels[index] : buffer.pixels[index];
    if (!current) {
      continue;
    }

    visitedIndices.add(index);
    const shaded = shadeHexColor(current, options);
    if (shaded === current.toLowerCase()) {
      continue;
    }

    if (!nextPixels) {
      nextPixels = [...buffer.pixels];
    }
    nextPixels[index] = shaded;
  }

  if (!nextPixels) {
    return { buffer, changed: false };
  }

  return {
    buffer: {
      width: buffer.width,
      height: buffer.height,
      pixels: nextPixels,
    },
    changed: true,
  };
}
