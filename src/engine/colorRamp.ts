/**
 * Pure TypeScript pixel-art Color Ramp & Color Harmony generator:
 * - Hue-shifted shadow -> base -> highlight shade ramps (warmer highlights toward yellow,
 *   cooler shadows toward indigo, preserving neutral grays).
 * - Foreground-to-Background gradient ramps in vivid HSL shortest-arc or linear RGB space.
 * - Classic color-wheel harmony schemes (Complementary, Analogous, Triadic,
 *   Split-Complementary, Tetradic).
 *
 * Zero React dependencies.
 */

import type { HexColor } from '../types';
import { hexToHsl, hslToHex, parseHexRgb, rgbToHex } from './colorUtils';

/** Supported step counts for generated color ramps. */
export type ColorRampSteps = 3 | 5 | 7 | 9;

/** Ordered list of supported ramp step counts. */
export const COLOR_RAMP_STEP_OPTIONS: readonly ColorRampSteps[] = [3, 5, 7, 9];

/** Interpolation space used when blending FG -> BG ramps. */
export type RampBlendSpace = 'hsl' | 'rgb';

/** Supported classic color-wheel harmony modes. */
export type ColorHarmonyMode =
  | 'complementary'
  | 'analogous'
  | 'triadic'
  | 'split-complementary'
  | 'tetradic';

export interface ColorHarmonyEntry {
  color: HexColor;
  label: string;
}

export interface ShadeRampOptions {
  /** Number of swatches in the generated ramp (`3`, `5`, `7`, or `9`). */
  steps: ColorRampSteps;
  /** When `true`, shifts highlights warmer toward yellow (60°) and shadows cooler toward indigo (240°). */
  hueShift?: boolean;
  /** Maximum hue shift in degrees at the extreme shadow/highlight ends (defaults to `24`). */
  maxHueShiftDeg?: number;
}

const HIGHLIGHT_TARGET_HUE = 60; // Warm yellow
const SHADOW_TARGET_HUE = 240; // Cool indigo/violet
const DEFAULT_MAX_HUE_SHIFT_DEG = 24;
const GRAY_SATURATION_THRESHOLD = 5;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function wrapHue(hue: number): number {
  const mod = hue % 360;
  return mod < 0 ? mod + 360 : mod;
}

/**
 * Moves `currentHue` toward `targetHue` along the shortest angular arc by `amountDeg`
 * (clamped so it never overshoots `targetHue`).
 */
function shiftHueToward(currentHue: number, targetHue: number, amountDeg: number): number {
  const diff = ((targetHue - currentHue + 540) % 360) - 180;
  if (diff === 0 || amountDeg <= 0) {
    return wrapHue(currentHue);
  }
  if (diff === -180) {
    return wrapHue(currentHue - amountDeg);
  }
  const step = Math.min(Math.abs(diff), amountDeg) * Math.sign(diff);
  return wrapHue(currentHue + step);
}

/**
 * Generates a pixel-art shadow-to-highlight color ramp centered on `baseColor`.
 * The middle swatch (`Math.floor(steps / 2)`) always equals `baseColor` exactly.
 * Pure neutral grays (`s <= 5`) vary in lightness only to stay untinted.
 */
export function generateShadeRamp(
  baseColor: HexColor,
  options: ShadeRampOptions,
): HexColor[] {
  const steps = options.steps;
  const hueShift = options.hueShift ?? true;
  const maxHueShift = Math.max(
    0,
    Math.min(60, options.maxHueShiftDeg ?? DEFAULT_MAX_HUE_SHIFT_DEG),
  );
  const normalizedBase = baseColor.toLowerCase() as HexColor;
  const baseHsl = hexToHsl(normalizedBase);
  const half = Math.floor(steps / 2);

  // Target shadow and highlight lightness endpoints relative to the base color
  const minShadowL = Math.max(6, Math.min(baseHsl.l - 12, Math.round(baseHsl.l * 0.28)));
  const maxHighlightL = Math.min(
    96,
    Math.max(baseHsl.l + 12, Math.round(baseHsl.l + (100 - baseHsl.l) * 0.72)),
  );

  const ramp: HexColor[] = [];

  for (let i = 0; i < steps; i += 1) {
    if (i === half) {
      ramp.push(normalizedBase);
      continue;
    }

    const offset = i - half; // negative = shadow, positive = highlight
    const t = Math.abs(offset) / half; // (0..1]
    const isShadow = offset < 0;

    const nextL = isShadow
      ? Math.round(baseHsl.l - (baseHsl.l - minShadowL) * t)
      : Math.round(baseHsl.l + (maxHighlightL - baseHsl.l) * t);

    let nextH = baseHsl.h;
    let nextS = baseHsl.s;

    if (baseHsl.s > GRAY_SATURATION_THRESHOLD) {
      if (hueShift) {
        const targetHue = isShadow ? SHADOW_TARGET_HUE : HIGHLIGHT_TARGET_HUE;
        nextH = shiftHueToward(baseHsl.h, targetHue, maxHueShift * t);
      }

      if (isShadow) {
        // Slightly boost saturation in shadows so dark tones stay rich instead of muddy
        nextS = clamp(Math.round(baseHsl.s + 10 * t), 0, 100);
      } else {
        // Gently soften saturation near bright highlights for natural specular roll-off
        nextS = clamp(Math.round(baseHsl.s - 8 * t), 0, 100);
      }
    }

    ramp.push(hslToHex(nextH, nextS, clamp(nextL, 0, 100)));
  }

  return ramp;
}

/**
 * Generates an evenly spaced color ramp blending from `startColor` (FG) to `endColor` (BG)
 * in either `'hsl'` (vivid shortest hue arc) or `'rgb'` (linear sRGB) space.
 * Endpoints `0` and `steps - 1` always match `startColor` and `endColor` exactly.
 */
export function generateBlendRamp(
  startColor: HexColor,
  endColor: HexColor,
  steps: ColorRampSteps,
  space: RampBlendSpace = 'hsl',
): HexColor[] {
  const startNorm = startColor.toLowerCase() as HexColor;
  const endNorm = endColor.toLowerCase() as HexColor;
  const ramp: HexColor[] = [];

  if (space === 'rgb') {
    const [r1, g1, b1] = parseHexRgb(startNorm);
    const [r2, g2, b2] = parseHexRgb(endNorm);

    for (let i = 0; i < steps; i += 1) {
      if (i === 0) {
        ramp.push(startNorm);
        continue;
      }
      if (i === steps - 1) {
        ramp.push(endNorm);
        continue;
      }
      const t = i / (steps - 1);
      ramp.push(
        rgbToHex(
          Math.round(r1 + (r2 - r1) * t),
          Math.round(g1 + (g2 - g1) * t),
          Math.round(b1 + (b2 - b1) * t),
        ),
      );
    }
    return ramp;
  }

  const hsl1 = hexToHsl(startNorm);
  const hsl2 = hexToHsl(endNorm);
  const startIsGray = hsl1.s <= GRAY_SATURATION_THRESHOLD;
  const endIsGray = hsl2.s <= GRAY_SATURATION_THRESHOLD;

  // Shortest hue arc; if either endpoint is achromatic gray, lock hue to the chromatic side
  let hueDelta = 0;
  let anchorHue = hsl1.h;
  if (startIsGray && !endIsGray) {
    anchorHue = hsl2.h;
    hueDelta = 0;
  } else if (!startIsGray && endIsGray) {
    anchorHue = hsl1.h;
    hueDelta = 0;
  } else {
    hueDelta = ((hsl2.h - hsl1.h + 540) % 360) - 180;
  }

  for (let i = 0; i < steps; i += 1) {
    if (i === 0) {
      ramp.push(startNorm);
      continue;
    }
    if (i === steps - 1) {
      ramp.push(endNorm);
      continue;
    }
    const t = i / (steps - 1);
    const h = wrapHue(anchorHue + hueDelta * t);
    const s = Math.round(hsl1.s + (hsl2.s - hsl1.s) * t);
    const l = Math.round(hsl1.l + (hsl2.l - hsl1.l) * t);
    ramp.push(hslToHex(h, s, l));
  }

  return ramp;
}

const HARMONY_OFFSETS: Record<
  ColorHarmonyMode,
  readonly { deg: number; label: string }[]
> = {
  complementary: [
    { deg: 0, label: 'Base' },
    { deg: 180, label: 'Complement (+180°)' },
  ],
  analogous: [
    { deg: -30, label: 'Analogous (-30°)' },
    { deg: 0, label: 'Base' },
    { deg: 30, label: 'Analogous (+30°)' },
  ],
  triadic: [
    { deg: 0, label: 'Base' },
    { deg: 120, label: 'Triad (+120°)' },
    { deg: 240, label: 'Triad (+240°)' },
  ],
  'split-complementary': [
    { deg: 0, label: 'Base' },
    { deg: 150, label: 'Split (+150°)' },
    { deg: 210, label: 'Split (+210°)' },
  ],
  tetradic: [
    { deg: 0, label: 'Base' },
    { deg: 90, label: 'Square (+90°)' },
    { deg: 180, label: 'Square (+180°)' },
    { deg: 270, label: 'Square (+270°)' },
  ],
};

/**
 * Generates coordinated color-wheel harmony swatches from `baseColor` for the chosen scheme.
 */
export function generateColorHarmony(
  baseColor: HexColor,
  mode: ColorHarmonyMode,
): ColorHarmonyEntry[] {
  const normalizedBase = baseColor.toLowerCase() as HexColor;
  const hsl = hexToHsl(normalizedBase);
  const offsets = HARMONY_OFFSETS[mode];

  return offsets.map(({ deg, label }) => {
    if (deg === 0) {
      return { color: normalizedBase, label };
    }
    return {
      color: hslToHex(wrapHue(hsl.h + deg), hsl.s, hsl.l),
      label,
    };
  });
}
