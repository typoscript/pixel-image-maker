/**
 * Pure TypeScript export preprocessing utilities:
 * - Tight opaque bounding-box detection & transparent-border trimming
 * - Uniform transparent padding around exported sprites
 * - Multi-tab uniform-cell sprite sheet packing (horizontal strip or grid) + JSON metadata
 *
 * Keep this module framework-agnostic (zero React dependencies).
 */

import type { PixelBuffer, PixelColor } from '../types';

export interface OpaqueBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface TrimAndPadOptions {
  trimTransparent: boolean;
  padding: number;
}

export type SpriteSheetLayout = 'strip' | 'grid';

export interface SpriteSheetFrameInput {
  name: string;
  buffer: PixelBuffer;
}

export interface SpriteSheetOptions {
  layout: SpriteSheetLayout;
  columns?: number;
  spacing: number;
  padding: number;
  trimEachFrame: boolean;
}

export interface SpriteSheetFrameMeta {
  name: string;
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  cellX: number;
  cellY: number;
  cellWidth: number;
  cellHeight: number;
}

export interface SpriteSheetResult {
  buffer: PixelBuffer;
  columns: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  spacing: number;
  padding: number;
  frames: SpriteSheetFrameMeta[];
}

export const MAX_EXPORT_PADDING = 16;
export const MAX_SPRITE_SHEET_SPACING = 16;

function clampNonNegativeInt(value: number, max: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(max, Math.round(value)));
}

function createRawBuffer(width: number, height: number): PixelBuffer {
  const safeWidth = Math.max(1, Math.round(width));
  const safeHeight = Math.max(1, Math.round(height));
  return {
    width: safeWidth,
    height: safeHeight,
    pixels: new Array<PixelColor>(safeWidth * safeHeight).fill(null),
  };
}

/**
 * Finds the tight bounding box enclosing all non-transparent pixels in `buffer`.
 * Returns `null` if the entire buffer is transparent.
 */
export function getOpaqueBounds(buffer: PixelBuffer): OpaqueBounds | null {
  let minX = buffer.width;
  let minY = buffer.height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < buffer.height; y += 1) {
    const rowOffset = y * buffer.width;
    for (let x = 0; x < buffer.width; x += 1) {
      if (buffer.pixels[rowOffset + x] !== null) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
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
 * Optionally trims transparent outer borders from `buffer` and adds uniform
 * transparent padding around all four edges (in grid pixels).
 * If `trimTransparent` is enabled on a completely empty buffer, original
 * dimensions are preserved rather than producing a `0x0` image.
 */
export function trimAndPadPixelBuffer(
  buffer: PixelBuffer,
  options: TrimAndPadOptions,
): PixelBuffer {
  const padding = clampNonNegativeInt(options.padding, MAX_EXPORT_PADDING);
  const bounds = options.trimTransparent ? getOpaqueBounds(buffer) : null;

  const srcX = bounds ? bounds.minX : 0;
  const srcY = bounds ? bounds.minY : 0;
  const srcWidth = bounds ? bounds.width : buffer.width;
  const srcHeight = bounds ? bounds.height : buffer.height;

  if (
    srcX === 0 &&
    srcY === 0 &&
    srcWidth === buffer.width &&
    srcHeight === buffer.height &&
    padding === 0
  ) {
    return buffer;
  }

  const outWidth = srcWidth + padding * 2;
  const outHeight = srcHeight + padding * 2;
  const output = createRawBuffer(outWidth, outHeight);

  for (let y = 0; y < srcHeight; y += 1) {
    const srcRow = (srcY + y) * buffer.width;
    const dstRow = (padding + y) * outWidth + padding;
    for (let x = 0; x < srcWidth; x += 1) {
      output.pixels[dstRow + x] = buffer.pixels[srcRow + srcX + x] ?? null;
    }
  }

  return output;
}

/**
 * Packs multiple canvas buffers into a single uniform-cell sprite sheet `PixelBuffer`,
 * returning both the packed pixels and exact frame coordinates for game-engine metadata.
 */
export function packSpriteSheet(
  inputs: readonly SpriteSheetFrameInput[],
  options: SpriteSheetOptions,
): SpriteSheetResult {
  if (inputs.length === 0) {
    return {
      buffer: createRawBuffer(1, 1),
      columns: 1,
      rows: 1,
      cellWidth: 1,
      cellHeight: 1,
      spacing: 0,
      padding: 0,
      frames: [],
    };
  }

  const spacing = clampNonNegativeInt(options.spacing, MAX_SPRITE_SHEET_SPACING);
  const padding = clampNonNegativeInt(options.padding, MAX_EXPORT_PADDING);

  const prepared = inputs.map((input) => ({
    name: input.name,
    buffer: options.trimEachFrame
      ? trimAndPadPixelBuffer(input.buffer, { trimTransparent: true, padding: 0 })
      : input.buffer,
  }));

  let cellWidth = 1;
  let cellHeight = 1;
  for (const frame of prepared) {
    if (frame.buffer.width > cellWidth) cellWidth = frame.buffer.width;
    if (frame.buffer.height > cellHeight) cellHeight = frame.buffer.height;
  }

  const columns =
    options.layout === 'strip'
      ? prepared.length
      : Math.max(
          1,
          Math.min(
            prepared.length,
            Math.round(
              options.columns && Number.isFinite(options.columns)
                ? options.columns
                : Math.ceil(Math.sqrt(prepared.length)),
            ),
          ),
        );
  const rows = Math.ceil(prepared.length / columns);

  const sheetWidth =
    padding * 2 + columns * cellWidth + Math.max(0, columns - 1) * spacing;
  const sheetHeight =
    padding * 2 + rows * cellHeight + Math.max(0, rows - 1) * spacing;

  const output = createRawBuffer(sheetWidth, sheetHeight);
  const frames: SpriteSheetFrameMeta[] = [];

  prepared.forEach((entry, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const cellX = padding + col * (cellWidth + spacing);
    const cellY = padding + row * (cellHeight + spacing);
    const offsetX = Math.floor((cellWidth - entry.buffer.width) / 2);
    const offsetY = Math.floor((cellHeight - entry.buffer.height) / 2);
    const frameX = cellX + offsetX;
    const frameY = cellY + offsetY;

    for (let y = 0; y < entry.buffer.height; y += 1) {
      const srcRow = y * entry.buffer.width;
      const dstRow = (frameY + y) * sheetWidth + frameX;
      for (let x = 0; x < entry.buffer.width; x += 1) {
        output.pixels[dstRow + x] = entry.buffer.pixels[srcRow + x] ?? null;
      }
    }

    frames.push({
      name: entry.name,
      index,
      x: frameX,
      y: frameY,
      width: entry.buffer.width,
      height: entry.buffer.height,
      cellX,
      cellY,
      cellWidth,
      cellHeight,
    });
  });

  return {
    buffer: output,
    columns,
    rows,
    cellWidth,
    cellHeight,
    spacing,
    padding,
    frames,
  };
}

/**
 * Formats sprite sheet metadata as pretty-printed JSON scaled by the chosen export multiplier.
 */
export function formatSpriteSheetMetadataJson(
  sheet: SpriteSheetResult,
  scale: number,
): string {
  const safeScale = Math.max(1, Math.round(Number.isFinite(scale) ? scale : 1));
  const payload = {
    meta: {
      size: {
        w: sheet.buffer.width * safeScale,
        h: sheet.buffer.height * safeScale,
      },
      scale: safeScale,
      columns: sheet.columns,
      rows: sheet.rows,
      cellSize: {
        w: sheet.cellWidth * safeScale,
        h: sheet.cellHeight * safeScale,
      },
      spacing: sheet.spacing * safeScale,
      padding: sheet.padding * safeScale,
    },
    frames: sheet.frames.map((frame) => ({
      name: frame.name,
      index: frame.index,
      frame: {
        x: frame.x * safeScale,
        y: frame.y * safeScale,
        w: frame.width * safeScale,
        h: frame.height * safeScale,
      },
      cell: {
        x: frame.cellX * safeScale,
        y: frame.cellY * safeScale,
        w: frame.cellWidth * safeScale,
        h: frame.cellHeight * safeScale,
      },
    })),
  };

  return JSON.stringify(payload, null, 2);
}
