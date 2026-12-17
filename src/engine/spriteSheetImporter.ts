/**
 * Pure TypeScript Sprite Sheet Slicer engine.
 * Divides a sprite sheet image into uniform grid cells (supporting Columns x Rows,
 * outer margin, inner cell spacing, and optional empty-frame filtering) and converts
 * each cell into a crisp `PixelBuffer`.
 *
 * Zero React dependencies.
 */

import type { ImageImportOptions, PixelBuffer } from '../types';
import { MAX_IMPORT_FRAMES } from './gifImporter';
import { computeDrawPlacement, rgbaDataToPixelBuffer } from './imageImporter';
import { clampGridSize, countOpaquePixels } from './pixelBuffer';

export interface SpriteSheetSliceOptions {
  columns: number;
  rows: number;
  /** Spacing in source pixels between adjacent cells (`0..64`). */
  spacing: number;
  /** Outer margin in source pixels around the sheet perimeter (`0..64`). */
  margin: number;
  /** Skip completely transparent cells when building output frames. */
  skipEmptyFrames: boolean;
}

export interface SpriteSheetSliceRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  col: number;
  row: number;
  index: number;
}

export interface SpriteSheetLayoutResult {
  slices: SpriteSheetSliceRect[];
  cellWidth: number;
  cellHeight: number;
  totalCells: number;
  truncated: boolean;
}

export interface SlicedSpriteSheetResult {
  frames: PixelBuffer[];
  totalCells: number;
  skippedEmptyCount: number;
  truncated: boolean;
}

function clampGridAxis(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  return Math.max(1, Math.min(MAX_IMPORT_FRAMES, Math.trunc(value)));
}

function clampOffsetPx(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(64, Math.trunc(value)));
}

/**
 * Heuristically suggests initial `columns` and `rows` for a sprite sheet based on aspect ratio.
 * Recognizes exact horizontal strips (e.g. 128x32 -> 4x1) and vertical strips (32x128 -> 1x4).
 */
export function suggestSpriteSheetGrid(
  sourceWidth: number,
  sourceHeight: number,
): { columns: number; rows: number } {
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    return { columns: 2, rows: 1 };
  }

  if (sourceWidth > sourceHeight && sourceWidth % sourceHeight === 0) {
    const ratio = sourceWidth / sourceHeight;
    if (ratio >= 2 && ratio <= MAX_IMPORT_FRAMES) {
      return { columns: ratio, rows: 1 };
    }
  }

  if (sourceHeight > sourceWidth && sourceHeight % sourceWidth === 0) {
    const ratio = sourceHeight / sourceWidth;
    if (ratio >= 2 && ratio <= MAX_IMPORT_FRAMES) {
      return { columns: 1, rows: ratio };
    }
  }

  if (sourceWidth >= sourceHeight * 1.5) {
    const estimated = Math.max(2, Math.min(16, Math.round(sourceWidth / sourceHeight)));
    return { columns: estimated, rows: 1 };
  }

  if (sourceHeight >= sourceWidth * 1.5) {
    const estimated = Math.max(2, Math.min(16, Math.round(sourceHeight / sourceWidth)));
    return { columns: 1, rows: estimated };
  }

  return { columns: 2, rows: 2 };
}

/**
 * Computes source-image slice rectangles for a sprite sheet grid in row-major order,
 * capping output slices at `MAX_IMPORT_FRAMES`.
 */
export function computeSpriteSheetSlices(
  sourceWidth: number,
  sourceHeight: number,
  options: Pick<SpriteSheetSliceOptions, 'columns' | 'rows' | 'spacing' | 'margin'>,
): SpriteSheetLayoutResult {
  const columns = clampGridAxis(options.columns);
  const rows = clampGridAxis(options.rows);
  const spacing = clampOffsetPx(options.spacing);
  const margin = clampOffsetPx(options.margin);

  const usableWidth = sourceWidth - margin * 2 - spacing * (columns - 1);
  const usableHeight = sourceHeight - margin * 2 - spacing * (rows - 1);

  if (usableWidth < columns || usableHeight < rows) {
    return {
      slices: [],
      cellWidth: 0,
      cellHeight: 0,
      totalCells: columns * rows,
      truncated: false,
    };
  }

  const cellWidth = usableWidth / columns;
  const cellHeight = usableHeight / rows;
  const totalCells = columns * rows;
  const maxSlices = Math.min(totalCells, MAX_IMPORT_FRAMES);
  const slices: SpriteSheetSliceRect[] = [];

  for (let row = 0; row < rows && slices.length < maxSlices; row += 1) {
    const sy = margin + row * (cellHeight + spacing);
    for (let col = 0; col < columns && slices.length < maxSlices; col += 1) {
      const sx = margin + col * (cellWidth + spacing);
      slices.push({
        sx,
        sy,
        sw: cellWidth,
        sh: cellHeight,
        col,
        row,
        index: slices.length,
      });
    }
  }

  return {
    slices,
    cellWidth,
    cellHeight,
    totalCells,
    truncated: totalCells > MAX_IMPORT_FRAMES,
  };
}

/**
 * Slices a loaded `CanvasImageSource` sprite sheet into individual `PixelBuffer` frames.
 */
export function sliceImageToPixelBuffers(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  sliceOptions: SpriteSheetSliceOptions,
  importOptions: ImageImportOptions,
): SlicedSpriteSheetResult {
  if (typeof document === 'undefined') {
    throw new Error('Sprite sheet slicing requires a browser DOM environment.');
  }

  const layout = computeSpriteSheetSlices(sourceWidth, sourceHeight, sliceOptions);
  if (layout.slices.length === 0) {
    return {
      frames: [],
      totalCells: layout.totalCells,
      skippedEmptyCount: 0,
      truncated: layout.truncated,
    };
  }

  const targetWidth = clampGridSize(importOptions.width);
  const targetHeight = clampGridSize(importOptions.height);

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Failed to acquire 2D context for sprite sheet slicing.');
  }

  const useSmooth = importOptions.samplingMode === 'smooth';
  const frames: PixelBuffer[] = [];
  let skippedEmptyCount = 0;

  for (const slice of layout.slices) {
    ctx.clearRect(0, 0, targetWidth, targetHeight);
    ctx.imageSmoothingEnabled = useSmooth;
    if (useSmooth) {
      ctx.imageSmoothingQuality = 'high';
    }

    const placement = computeDrawPlacement(
      slice.sw,
      slice.sh,
      targetWidth,
      targetHeight,
      importOptions.fitMode,
    );

    ctx.drawImage(
      source,
      slice.sx + placement.sx,
      slice.sy + placement.sy,
      placement.sw,
      placement.sh,
      placement.dx,
      placement.dy,
      placement.dw,
      placement.dh,
    );

    const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
    const buffer = rgbaDataToPixelBuffer(
      imageData.data,
      targetWidth,
      targetHeight,
      importOptions.alphaThreshold,
      importOptions.maxColors,
    );

    if (sliceOptions.skipEmptyFrames && countOpaquePixels(buffer) === 0) {
      skippedEmptyCount += 1;
      continue;
    }

    frames.push(buffer);
  }

  return {
    frames,
    totalCells: layout.totalCells,
    skippedEmptyCount,
    truncated: layout.truncated,
  };
}

/**
 * Renders the source sprite sheet with crisp dashed slice grid lines and frame indices
 * into a PNG Data URL for visual alignment verification inside `ImportModal`.
 */
export function renderSpriteSheetGridPreviewDataUrl(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  slices: readonly SpriteSheetSliceRect[],
): string {
  if (typeof document === 'undefined' || sourceWidth <= 0 || sourceHeight <= 0) {
    return '';
  }

  const maxPreviewDim = 240;
  const scale =
    Math.max(sourceWidth, sourceHeight) <= maxPreviewDim
      ? Math.max(1, Math.floor(maxPreviewDim / Math.max(sourceWidth, sourceHeight)))
      : maxPreviewDim / Math.max(sourceWidth, sourceHeight);

  const canvasW = Math.max(1, Math.round(sourceWidth * scale));
  const canvasH = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return '';
  }

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0, canvasW, canvasH);

  // Draw crisp dual-contrast cell boundaries
  for (const slice of slices) {
    const rx = Math.round(slice.sx * scale) + 0.5;
    const ry = Math.round(slice.sy * scale) + 0.5;
    const rw = Math.max(1, Math.round(slice.sw * scale) - 1);
    const rh = Math.max(1, Math.round(slice.sh * scale) - 1);

    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.strokeRect(rx, ry, rw, rh);

    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.95)';
    ctx.setLineDash([4, 2]);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.restore();
  }

  return canvas.toDataURL('image/png');
}
