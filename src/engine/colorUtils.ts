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
