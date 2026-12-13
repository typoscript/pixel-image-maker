/**
 * Pure TypeScript pixel clipboard engine supporting:
 * - Lossless Copy & Cut from active selections (including floating pixels) or full active layers
 * - Smart Paste into floating `PixelSelection` overlays across layers and canvas tabs
 * - System clipboard PNG encoding & external image decoding helpers.
 */

import type {
  GridDimensions,
  GridPoint,
  PixelBuffer,
  PixelClipboardData,
  PixelColor,
  PixelSelection,
} from '../types';
import { exportBufferToPngBlob } from './exporters';
import { loadImageElementFromFile, rgbaDataToPixelBuffer } from './imageImporter';
import {
  clearPixelBuffer,
  clonePixelBuffer,
  getPixel,
  isWithinBounds,
} from './pixelBuffer';
import {
  deleteSelectionFromBuffer,
  getTranslatedSelectionPoints,
} from './selection';

export interface ClipboardCutResult {
  clipboard: PixelClipboardData | null;
  buffer: PixelBuffer;
  changed: boolean;
}

/**
 * Extracts tight opaque bounding pixels from `buffer` into a `PixelClipboardData` payload.
 * Returns `null` when `buffer` contains no opaque pixels.
 */
export function pixelBufferToClipboardData(
  buffer: PixelBuffer,
  originOffsetX: number = 0,
  originOffsetY: number = 0,
): PixelClipboardData | null {
  let minX = buffer.width;
  let minY = buffer.height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < buffer.height; y += 1) {
    const rowOffset = y * buffer.width;
    for (let x = 0; x < buffer.width; x += 1) {
      if (buffer.pixels[rowOffset + x] !== null) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  const width = maxX - minX + 1;
  const height = maxY - minY + 1;
  const points: GridPoint[] = [];
  const pixels: PixelColor[] = [];

  for (let y = minY; y <= maxY; y += 1) {
    const rowOffset = y * buffer.width;
    for (let x = minX; x <= maxX; x += 1) {
      points.push({ x: x - minX, y: y - minY });
      pixels.push(buffer.pixels[rowOffset + x] ?? null);
    }
  }

  return {
    shape: 'rectangle',
    width,
    height,
    originX: originOffsetX + minX,
    originY: originOffsetY + minY,
    points,
    pixels,
  };
}

/**
 * Copies pixels from the active selection (including floating pixels) or, when no selection
 * is active, copies the tight opaque bounding box of `buffer`.
 * Returns `null` if there are no opaque pixels to copy.
 */
export function copySelectionToClipboard(
  buffer: PixelBuffer,
  selection: PixelSelection | null,
): PixelClipboardData | null {
  if (!selection) {
    return pixelBufferToClipboardData(buffer);
  }

  const translatedPoints = getTranslatedSelectionPoints(selection);
  if (translatedPoints.length === 0) {
    return null;
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let hasOpaquePixel = false;
  const capturedPixels: PixelColor[] = new Array<PixelColor>(translatedPoints.length);

  for (let i = 0; i < translatedPoints.length; i += 1) {
    const point = translatedPoints[i];
    if (!point) {
      capturedPixels[i] = null;
      continue;
    }

    const color =
      selection.floatingPixels !== null
        ? (selection.floatingPixels[i] ?? null)
        : isWithinBounds(buffer, point.x, point.y)
          ? getPixel(buffer, point.x, point.y)
          : null;

    capturedPixels[i] = color;
    if (color !== null) {
      hasOpaquePixel = true;
    }

    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }

  if (!hasOpaquePixel || !Number.isFinite(minX) || !Number.isFinite(minY)) {
    return null;
  }

  const relativePoints: GridPoint[] = translatedPoints.map((point) => ({
    x: point.x - minX,
    y: point.y - minY,
  }));

  return {
    shape: selection.shape,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    originX: minX,
    originY: minY,
    points: relativePoints,
    pixels: capturedPixels,
  };
}

/**
 * Copies pixels from the selection (or active layer if no selection exists) and deletes
 * them from `buffer` in one atomic operation.
 */
export function cutSelectionToClipboard(
  buffer: PixelBuffer,
  selection: PixelSelection | null,
): ClipboardCutResult {
  const clipboard = copySelectionToClipboard(buffer, selection);
  if (!clipboard) {
    return {
      clipboard: null,
      buffer,
      changed: false,
    };
  }

  if (selection) {
    const deleted = deleteSelectionFromBuffer(buffer, selection);
    return {
      clipboard,
      buffer: deleted.buffer,
      changed: deleted.changed,
    };
  }

  return {
    clipboard,
    buffer: clearPixelBuffer(buffer),
    changed: true,
  };
}

/**
 * Creates a floating `PixelSelection` positioned on `targetBuffer` from `clipboard`.
 * Preserves the original coordinates when the pasted region fits inside `targetBuffer`;
 * otherwise centers the pasted artwork on the target canvas.
 */
export function createPastedSelection(
  targetBuffer: PixelBuffer,
  clipboard: PixelClipboardData,
): PixelSelection {
  const fitsOriginalOrigin =
    clipboard.originX >= 0 &&
    clipboard.originY >= 0 &&
    clipboard.originX + clipboard.width <= targetBuffer.width &&
    clipboard.originY + clipboard.height <= targetBuffer.height;

  const pasteX = fitsOriginalOrigin
    ? clipboard.originX
    : Math.floor((targetBuffer.width - clipboard.width) / 2);
  const pasteY = fitsOriginalOrigin
    ? clipboard.originY
    : Math.floor((targetBuffer.height - clipboard.height) / 2);

  const basePoints: GridPoint[] = clipboard.points.map((point) => ({
    x: point.x + pasteX,
    y: point.y + pasteY,
  }));

  return {
    shape: clipboard.shape,
    basePoints,
    offsetX: 0,
    offsetY: 0,
    floatingPixels: [...clipboard.pixels],
    baseLayerBuffer: clonePixelBuffer(targetBuffer),
  };
}

/**
 * Converts a `PixelClipboardData` payload into a tightly cropped `PixelBuffer`
 * suitable for `1x` PNG system-clipboard export.
 */
export function clipboardDataToPixelBuffer(clipboard: PixelClipboardData): PixelBuffer {
  const width = Math.max(1, Math.trunc(clipboard.width));
  const height = Math.max(1, Math.trunc(clipboard.height));
  const pixels = new Array<PixelColor>(width * height).fill(null);

  for (let i = 0; i < clipboard.points.length; i += 1) {
    const point = clipboard.points[i];
    const color = clipboard.pixels[i];
    if (!point || !color) {
      continue;
    }
    if (point.x < 0 || point.y < 0 || point.x >= width || point.y >= height) {
      continue;
    }
    pixels[point.y * width + point.x] = color;
  }

  return { width, height, pixels };
}

/**
 * Renders a `PixelClipboardData` payload into a crisp `1x` transparent PNG `Blob`.
 */
export async function exportClipboardToPngBlob(
  clipboard: PixelClipboardData,
): Promise<Blob> {
  const buffer = clipboardDataToPixelBuffer(clipboard);
  return exportBufferToPngBlob(buffer, {
    scale: 1,
    backgroundColor: null,
  });
}

/**
 * Decodes an external pasted image `File` into a `PixelClipboardData` entry sized to fit
 * `targetBounds`. Images smaller than or equal to `targetBounds` are preserved 1:1 with
 * crisp nearest-neighbor sampling; larger images are proportionally scaled to fit.
 */
export async function decodeImageFileToClipboardData(
  file: File,
  targetBounds: GridDimensions,
): Promise<PixelClipboardData | null> {
  if (typeof document === 'undefined') {
    return null;
  }

  const image = await loadImageElementFromFile(file);
  const naturalWidth = image.naturalWidth;
  const naturalHeight = image.naturalHeight;

  let drawWidth = naturalWidth;
  let drawHeight = naturalHeight;
  let useSmooth = false;

  if (naturalWidth > targetBounds.width || naturalHeight > targetBounds.height) {
    const scale = Math.min(
      targetBounds.width / naturalWidth,
      targetBounds.height / naturalHeight,
    );
    drawWidth = Math.max(1, Math.round(naturalWidth * scale));
    drawHeight = Math.max(1, Math.round(naturalHeight * scale));
    useSmooth =
      naturalWidth > targetBounds.width * 2 || naturalHeight > targetBounds.height * 2;
  }

  const canvas = document.createElement('canvas');
  canvas.width = drawWidth;
  canvas.height = drawHeight;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return null;
  }

  ctx.clearRect(0, 0, drawWidth, drawHeight);
  ctx.imageSmoothingEnabled = useSmooth;
  if (useSmooth) {
    ctx.imageSmoothingQuality = 'high';
  }
  ctx.drawImage(image, 0, 0, drawWidth, drawHeight);

  const imageData = ctx.getImageData(0, 0, drawWidth, drawHeight);
  const buffer = rgbaDataToPixelBuffer(imageData.data, drawWidth, drawHeight, 128, 0);
  const originX = Math.floor((targetBounds.width - drawWidth) / 2);
  const originY = Math.floor((targetBounds.height - drawHeight) / 2);

  return pixelBufferToClipboardData(buffer, originX, originY);
}
