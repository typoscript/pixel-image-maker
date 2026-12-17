/**
 * Shared editor constants, default color palettes, zoom levels, and tool labels.
 */

import type { DrawingTool, HexColor } from '../types';

export const FAVORITE_COLORS_STORAGE_KEY = 'pixel-image-maker:favorite-colors';
export const CUSTOM_SWATCHES_STORAGE_KEY = 'pixel-image-maker:custom-swatches';
export const EDITOR_THEME_STORAGE_KEY = 'pixel-image-maker:theme';
export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'pixel-image-maker:sidebar-collapsed';

export const DEFAULT_FAVORITE_COLORS: readonly HexColor[] = [
  '#ef4444', // 1: Red
  '#f97316', // 2: Orange
  '#eab308', // 3: Yellow
  '#22c55e', // 4: Green
  '#3b82f6', // 5: Blue
  '#4f46e5', // 6: Indigo
  '#a855f7', // 7: Purple
  '#000000', // 8: Black
  '#ffffff', // 9: White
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
  shade: 'Shade',
  fill: 'Fill',
  gradient: 'Gradient',
  eyedropper: 'Eyedropper',
  select: 'Select',
  line: 'Line',
  rectangle: 'Rectangle',
  ellipse: 'Ellipse',
};

/**
 * Computes a comfortable default integer cell size so grids from `8x8` up to `100x100`
 * fit cleanly inside the available stage (`~512px` on desktop, auto-fitted on mobile/tablet)
 * at 100% zoom while always preserving crisp integer scaling.
 */
export function computeBasePixelScale(
  width: number,
  height: number,
  targetStageSize: number = 512,
): number {
  const longestSide = Math.max(width, height);
  const clampedTarget = Math.max(128, Math.min(512, Math.floor(targetStageSize)));
  const minScale = clampedTarget >= 512 ? 4 : 1;
  return Math.max(minScale, Math.min(40, Math.floor(clampedTarget / longestSide)));
}
