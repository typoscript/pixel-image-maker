/**
 * Crisp 24x24 inline SVG custom cursor definitions for each drawing and shape tool.
 * Uses dual dark/white strokes so every cursor remains visible over both dark and light pixels.
 */

import type { DrawingTool, SelectionShape, ShapeFillMode } from '../types';

function makeSvgCursor(
  innerMarkup: string,
  hotspotX: number,
  hotspotY: number,
  fallback: string = 'crosshair',
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">${innerMarkup}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hotspotX} ${hotspotY}, ${fallback}`;
}

const PRECISION_CROSSHAIR = `
  <path d="M9 2v5M9 11v5M2 9h5M11 9h5" stroke="#ffffff" stroke-width="3.2" stroke-linecap="square"/>
  <path d="M9 2v5M9 11v5M2 9h5M11 9h5" stroke="#111827" stroke-width="1.4" stroke-linecap="square"/>
`;

const BASE_CURSORS: Record<
  Exclude<DrawingTool, 'rectangle' | 'ellipse' | 'select'>,
  string
> = {
  pencil: makeSvgCursor(
    `
      <path d="M3 21l2.2-5.8L16.4 4a1.8 1.8 0 0 1 2.6 0l1 1a1.8 1.8 0 0 1 0 2.6L8.8 18.8 3 21Z" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"/>
      <path d="M3 21l2.2-5.8L16.4 4a1.8 1.8 0 0 1 2.6 0l1 1a1.8 1.8 0 0 1 0 2.6L8.8 18.8 3 21Z" fill="#f8fafc" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M14.2 6.2l3.6 3.6" stroke="#111827" stroke-width="1.4"/>
      <path d="M3 21l3.6-1.4-2.2-2.2L3 21Z" fill="#111827"/>
    `,
    2,
    21,
  ),
  eraser: makeSvgCursor(
    `
      <path d="M4 19.5l5.4-5.4 6.2-6.2a1.7 1.7 0 0 1 2.4 0l2.6 2.6a1.7 1.7 0 0 1 0 2.4L14 19.5H4Z" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"/>
      <path d="M4 19.5l5.4-5.4 6.2-6.2a1.7 1.7 0 0 1 2.4 0l2.6 2.6a1.7 1.7 0 0 1 0 2.4L14 19.5H4Z" fill="#fda4af" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M8.6 14.9l4.6 4.6H4l4.6-4.6Z" fill="#f8fafc" stroke="#111827" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M3 20.5h13" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M3 20.5h13" stroke="#111827" stroke-width="1.4" stroke-linecap="round"/>
    `,
    4,
    20,
  ),
  shade: makeSvgCursor(
    `
      ${PRECISION_CROSSHAIR}
      <circle cx="17.5" cy="17.5" r="4.5" stroke="#ffffff" stroke-width="2.8"/>
      <circle cx="17.5" cy="17.5" r="4.5" fill="#f8fafc" stroke="#111827" stroke-width="1.4"/>
      <path d="M17.5 13a4.5 4.5 0 0 0 0 9Z" fill="#111827"/>
    `,
    9,
    9,
  ),
  fill: makeSvgCursor(
    `
      <path d="M6.5 11.5L13 5l6 6-6.5 6.5a1.5 1.5 0 0 1-2.1 0l-3.9-3.9a1.5 1.5 0 0 1 0-2.1Z" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"/>
      <path d="M6.5 11.5L13 5l6 6-6.5 6.5a1.5 1.5 0 0 1-2.1 0l-3.9-3.9a1.5 1.5 0 0 1 0-2.1Z" fill="#e2e8f0" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M4.5 14.5c-1.1 1.6-2 2.8-2 4a2 2 0 1 0 4 0c0-1.2-.9-2.4-2-4Z" stroke="#ffffff" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M4.5 14.5c-1.1 1.6-2 2.8-2 4a2 2 0 1 0 4 0c0-1.2-.9-2.4-2-4Z" fill="#6366f1" stroke="#111827" stroke-width="1.3" stroke-linejoin="round"/>
    `,
    4,
    19,
  ),
  gradient: makeSvgCursor(
    `
      ${PRECISION_CROSSHAIR}
      <rect x="13" y="14.5" width="9" height="7" rx="0.8" fill="#f8fafc" stroke="#ffffff" stroke-width="2.4"/>
      <rect x="13" y="14.5" width="9" height="7" rx="0.8" fill="#e2e8f0" stroke="#111827" stroke-width="1.3"/>
      <rect x="13.8" y="15.3" width="3" height="5.4" fill="#6366f1"/>
      <rect x="17" y="15.3" width="1.6" height="1.6" fill="#6366f1"/>
      <rect x="17" y="18.7" width="1.6" height="1.6" fill="#6366f1"/>
      <rect x="18.8" y="17" width="1.6" height="1.6" fill="#6366f1"/>
    `,
    9,
    9,
  ),
  eyedropper: makeSvgCursor(
    `
      <path d="M3 21l2.5-1 7.8-7.8 1.5 1.5 1.4-1.4-1.2-1.2 3.2-3.2a1.8 1.8 0 0 0-2.5-2.5l-3.2 3.2-1.2-1.2-1.4 1.4 1.5 1.5L3.6 18 3 21Z" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"/>
      <path d="M3 21l2.5-1 7.8-7.8 1.5 1.5 1.4-1.4-1.2-1.2 3.2-3.2a1.8 1.8 0 0 0-2.5-2.5l-3.2 3.2-1.2-1.2-1.4 1.4 1.5 1.5L3.6 18 3 21Z" fill="#f8fafc" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M13.5 8.5l2 2" stroke="#111827" stroke-width="1.5"/>
    `,
    2,
    21,
    'copy',
  ),
  line: makeSvgCursor(
    `
      ${PRECISION_CROSSHAIR}
      <path d="M13.5 21L21 13.5" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M13.5 21L21 13.5" stroke="#111827" stroke-width="1.6" stroke-linecap="round"/>
    `,
    9,
    9,
  ),
};

const RECTANGLE_CURSORS: Record<ShapeFillMode, string> = {
  outline: makeSvgCursor(
    `
      ${PRECISION_CROSSHAIR}
      <rect x="13.5" y="15" width="8" height="6" rx="0.5" stroke="#ffffff" stroke-width="3"/>
      <rect x="13.5" y="15" width="8" height="6" rx="0.5" stroke="#111827" stroke-width="1.5"/>
    `,
    9,
    9,
  ),
  filled: makeSvgCursor(
    `
      ${PRECISION_CROSSHAIR}
      <rect x="13.5" y="15" width="8" height="6" rx="0.5" fill="#111827" stroke="#ffffff" stroke-width="2.4"/>
      <rect x="13.5" y="15" width="8" height="6" rx="0.5" fill="#6366f1" stroke="#111827" stroke-width="1.2"/>
    `,
    9,
    9,
  ),
};

const ELLIPSE_CURSORS: Record<ShapeFillMode, string> = {
  outline: makeSvgCursor(
    `
      ${PRECISION_CROSSHAIR}
      <ellipse cx="17.5" cy="18" rx="4.2" ry="3.3" stroke="#ffffff" stroke-width="3"/>
      <ellipse cx="17.5" cy="18" rx="4.2" ry="3.3" stroke="#111827" stroke-width="1.5"/>
    `,
    9,
    9,
  ),
  filled: makeSvgCursor(
    `
      ${PRECISION_CROSSHAIR}
      <ellipse cx="17.5" cy="18" rx="4.2" ry="3.3" fill="#111827" stroke="#ffffff" stroke-width="2.4"/>
      <ellipse cx="17.5" cy="18" rx="4.2" ry="3.3" fill="#6366f1" stroke="#111827" stroke-width="1.2"/>
    `,
    9,
    9,
  ),
};

const SELECT_CURSORS: Record<SelectionShape, string> = {
  rectangle: makeSvgCursor(
    `
      ${PRECISION_CROSSHAIR}
      <rect x="13.5" y="15" width="8" height="6" rx="0.5" stroke="#ffffff" stroke-width="2.8" stroke-dasharray="2.5 1.8"/>
      <rect x="13.5" y="15" width="8" height="6" rx="0.5" stroke="#111827" stroke-width="1.4" stroke-dasharray="2.5 1.8"/>
    `,
    9,
    9,
  ),
  ellipse: makeSvgCursor(
    `
      ${PRECISION_CROSSHAIR}
      <ellipse cx="17.5" cy="18" rx="4.2" ry="3.3" stroke="#ffffff" stroke-width="2.8" stroke-dasharray="2.5 1.8"/>
      <ellipse cx="17.5" cy="18" rx="4.2" ry="3.3" stroke="#111827" stroke-width="1.4" stroke-dasharray="2.5 1.8"/>
    `,
    9,
    9,
  ),
  lasso: makeSvgCursor(
    `
      ${PRECISION_CROSSHAIR}
      <path d="M13 17.5c0-2.1 2-3.5 4.4-3.5s4.3 1.4 4.3 3.5-1.9 3.4-4.3 3.4c-1.1 0-2-.3-2.8-.8l-1.4 1.6" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M13 17.5c0-2.1 2-3.5 4.4-3.5s4.3 1.4 4.3 3.5-1.9 3.4-4.3 3.4c-1.1 0-2-.3-2.8-.8l-1.4 1.6" stroke="#111827" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
    `,
    9,
    9,
  ),
  wand: makeSvgCursor(
    `
      <path d="M5 5l14 14" stroke="#ffffff" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M5 5l14 14" stroke="#111827" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M5 5l3 3" stroke="#facc15" stroke-width="2" stroke-linecap="round"/>
      <path d="M5 1v2.2M5 6.8V9M1 5h2.2M6.8 5H9" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M5 1v2.2M5 6.8V9M1 5h2.2M6.8 5H9" stroke="#6366f1" stroke-width="1.2" stroke-linecap="round"/>
    `,
    5,
    5,
  ),
};

/**
 * Returns the CSS `cursor` value for the active drawing tool, shape fill mode,
 * selection mode, and active layer visibility state.
 */
export function getToolCursor(
  tool: DrawingTool,
  shapeFillMode: ShapeFillMode,
  isLayerLocked: boolean,
  selectionShape: SelectionShape = 'rectangle',
  isHoveringSelection: boolean = false,
): string {
  if (isLayerLocked && tool !== 'eyedropper') {
    return 'not-allowed';
  }

  if (tool === 'select') {
    return isHoveringSelection ? 'move' : SELECT_CURSORS[selectionShape];
  }

  switch (tool) {
    case 'rectangle':
      return RECTANGLE_CURSORS[shapeFillMode];
    case 'ellipse':
      return ELLIPSE_CURSORS[shapeFillMode];
    default:
      return BASE_CURSORS[tool];
  }
}
