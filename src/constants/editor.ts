/**
 * Shared editor constants, default color palettes, zoom levels, and tool labels.
 */

import type { DrawingTool, HexColor } from '../types';

export const FAVORITE_COLORS_STORAGE_KEY = 'pixel-image-maker:favorite-colors';

export const DEFAULT_FAVORITE_COLORS: readonly HexColor[] = [
  '#000000',
  '#ffffff',
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#3b82f6',
  '#a855f7',
  '#ec4899',
];

export const DEFAULT_SWATCHES: readonly HexColor[] = [
  '#000000',
  '#1f2937',
  '#4b5563',
  '#9ca3af',
  '#d1d5db',
  '#ffffff',
  '#7f1d1d',
  '#dc2626',
  '#ef4444',
  '#f97316',
  '#f59e0b',
  '#eab308',
  '#84cc16',
  '#22c55e',
  '#10b981',
  '#14b8a6',
  '#06b6d4',
  '#0ea5e9',
  '#3b82f6',
  '#2563eb',
  '#4f46e5',
  '#7c3aed',
  '#a855f7',
  '#d946ef',
  '#ec4899',
  '#f43f5e',
  '#78350f',
  '#b45309',
  '#d97706',
  '#fcd34d',
  '#fed7aa',
  '#fbcfe8',
];

export const ZOOM_STEPS: readonly number[] = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

export const DEFAULT_ZOOM_INDEX = 3; // 100%

export const TOOL_LABELS: Record<DrawingTool, string> = {
  pencil: 'Pen',
  eraser: 'Eraser',
  fill: 'Fill',
  eyedropper: 'Eyedropper',
  line: 'Line',
  rectangle: 'Rectangle',
  ellipse: 'Ellipse',
};

/**
 * Computes a comfortable default integer cell size (`4..40` px) so grids from
 * `8x8` up to `100x100` fit cleanly around a ~512px canvas stage at 100% zoom.
 */
export function computeBasePixelScale(width: number, height: number): number {
  const longestSide = Math.max(width, height);
  return Math.max(4, Math.min(40, Math.floor(512 / longestSide)));
}
