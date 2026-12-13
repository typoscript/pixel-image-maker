/**
 * Pure TypeScript hex/RGB color validation, normalization, and formatting utilities.
 */

import type { HexColor } from '../types';

const FULL_HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;
const SHORT_HEX_PATTERN = /^#[0-9a-fA-F]{3}$/;

/**
 * Checks whether a string is a valid 6-digit `#RRGGBB` hex color.
 */
export function isValidHexColor(value: string): value is HexColor {
  return FULL_HEX_PATTERN.test(value.trim());
}

/**
 * Normalizes a `#RRGGBB` or `#RGB` hex string (with or without leading `#`)
 * into a lowercase `#rrggbb` `HexColor`. Returns `null` if invalid.
 */
export function normalizeHexColor(raw: string): HexColor | null {
  const trimmed = raw.trim();
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;

  if (FULL_HEX_PATTERN.test(withHash)) {
    return withHash.toLowerCase() as HexColor;
  }

  if (SHORT_HEX_PATTERN.test(withHash)) {
    const [, r, g, b] = withHash;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase() as HexColor;
  }

  return null;
}

function byteToHex(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0');
}

/**
 * Converts integer RGB channel values (`0..255`) into a lowercase `#rrggbb` `HexColor`.
 */
export function rgbToHex(r: number, g: number, b: number): HexColor {
  return `#${byteToHex(r)}${byteToHex(g)}${byteToHex(b)}` as HexColor;
}

/**
 * Parses a 6-digit `#RRGGBB` `HexColor` string into integer `[r, g, b]` channel values (`0..255`).
 */
export function parseHexRgb(hex: HexColor): [number, number, number] {
  const raw = hex.slice(1);
  return [
    Number.parseInt(raw.slice(0, 2), 16),
    Number.parseInt(raw.slice(2, 4), 16),
    Number.parseInt(raw.slice(4, 6), 16),
  ];
}

/**
 * Hue (`0..360`), Saturation (`0..100`), and Lightness (`0..100`) color representation.
 */
export interface HslColor {
  h: number;
  s: number;
  l: number;
}

function wrapHue(hue: number): number {
  if (!Number.isFinite(hue)) {
    return 0;
  }
  const mod = hue % 360;
  return mod < 0 ? mod + 360 : mod;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(100, value));
}

/**
 * Converts RGB channels (`0..255`) into HSL (`h: 0..360`, `s: 0..100`, `l: 0..100`).
 */
export function rgbToHsl(r: number, g: number, b: number): HslColor {
  const rn = Math.max(0, Math.min(255, r)) / 255;
  const gn = Math.max(0, Math.min(255, g)) / 255;
  const bn = Math.max(0, Math.min(255, b)) / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  if (delta === 0) {
    return { h: 0, s: 0, l: Math.round(l * 100) };
  }

  const s = delta / (1 - Math.abs(2 * l - 1));
  let h = 0;

  if (max === rn) {
    h = 60 * (((gn - bn) / delta) % 6);
  } else if (max === gn) {
    h = 60 * ((bn - rn) / delta + 2);
  } else {
    h = 60 * ((rn - gn) / delta + 4);
  }

  return {
    h: Math.round(wrapHue(h)) % 360,
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

/**
 * Converts HSL (`h: 0..360`, `s: 0..100`, `l: 0..100`) into integer `[r, g, b]` (`0..255`).
 */
export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = wrapHue(h);
  const sat = clampPercent(s) / 100;
  const light = clampPercent(l) / 100;

  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let rn = 0;
  let gn = 0;
  let bn = 0;

  if (hue < 60) {
    rn = c;
    gn = x;
  } else if (hue < 120) {
    rn = x;
    gn = c;
  } else if (hue < 180) {
    gn = c;
    bn = x;
  } else if (hue < 240) {
    gn = x;
    bn = c;
  } else if (hue < 300) {
    rn = x;
    bn = c;
  } else {
    rn = c;
    bn = x;
  }

  return [
    Math.round((rn + m) * 255),
    Math.round((gn + m) * 255),
    Math.round((bn + m) * 255),
  ];
}

/**
 * Converts a `#RRGGBB` `HexColor` to `HslColor`.
 */
export function hexToHsl(hex: HexColor): HslColor {
  const [r, g, b] = parseHexRgb(hex);
  return rgbToHsl(r, g, b);
}

/**
 * Converts HSL values (`h: 0..360`, `s: 0..100`, `l: 0..100`) into a lowercase `#rrggbb` `HexColor`.
 */
export function hslToHex(h: number, s: number, l: number): HexColor {
  const [r, g, b] = hslToRgb(h, s, l);
  return rgbToHex(r, g, b);
}

/** Maximum number of recently used colors retained in the palette's Recent Colors strip. */
export const MAX_RECENT_COLORS = 8;

/**
 * Inserts a hex color at the front of an MRU (most-recently-used) color list,
 * removing any case-insensitive duplicates and capping the list at `maxCount`.
 * Returns the original array reference when the color is already at index 0.
 */
export function pushRecentColor(
  recentColors: readonly HexColor[],
  color: HexColor,
  maxCount: number = MAX_RECENT_COLORS,
): HexColor[] {
  const normalized = color.toLowerCase() as HexColor;
  if (maxCount <= 0) {
    return [];
  }
  if (
    recentColors.length > 0 &&
    recentColors[0]?.toLowerCase() === normalized &&
    recentColors.length <= maxCount
  ) {
    return recentColors as HexColor[];
  }
  const deduplicated = recentColors.filter(
    (entry) => entry.toLowerCase() !== normalized,
  );
  return [normalized, ...deduplicated].slice(0, maxCount);
}
