/**
 * Pure TypeScript multi-size ICO (Favicon) binary packer and canvas frame renderer.
 * Embeds crisp nearest-neighbor PNG frames inside a standards-compliant `.ico` container.
 */

import type { HexColor, IcoExportOptions, PixelBuffer } from '../types';
import { computeOptimizedSvgRects } from './svgExporter';

export interface IcoPngEntry {
  size: number;
  pngData: Uint8Array;
}

export const DEFAULT_ICO_SIZES: readonly number[] = [16, 32, 48];

function normalizeIcoSizes(sizes: readonly number[] | undefined): number[] {
  const source = sizes && sizes.length > 0 ? sizes : DEFAULT_ICO_SIZES;
  const unique = new Set<number>();
  for (const raw of source) {
    if (!Number.isFinite(raw)) {
      continue;
    }
    const clamped = Math.max(16, Math.min(256, Math.round(raw)));
    unique.add(clamped);
  }
  if (unique.size === 0) {
    return [...DEFAULT_ICO_SIZES];
  }
  return Array.from(unique).sort((a, b) => a - b);
}

function renderBufferToSquareCanvas(
  buffer: PixelBuffer,
  targetSize: number,
  backgroundColor: HexColor | null,
): HTMLCanvasElement {
  if (typeof document === 'undefined') {
    throw new Error('ICO export requires a browser DOM environment.');
  }

  const sourceCanvas = document.createElement('canvas');
  sourceCanvas.width = buffer.width;
  sourceCanvas.height = buffer.height;
  const sourceCtx = sourceCanvas.getContext('2d');
  if (!sourceCtx) {
    throw new Error('Failed to acquire 2D rendering context for ICO source.');
  }
  sourceCtx.imageSmoothingEnabled = false;

  const rects = computeOptimizedSvgRects(buffer);
  let activeFill: HexColor | null = null;
  for (const rect of rects) {
    if (activeFill !== rect.color) {
      sourceCtx.fillStyle = rect.color;
      activeFill = rect.color;
    }
    sourceCtx.fillRect(rect.x, rect.y, rect.width, rect.height);
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D rendering context for ICO export.');
  }

  ctx.imageSmoothingEnabled = false;

  if (backgroundColor !== null) {
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, targetSize, targetSize);
  }

  const sourceAspect = buffer.width / buffer.height;
  let drawWidth = targetSize;
  let drawHeight = targetSize;

  if (sourceAspect > 1) {
    drawHeight = Math.max(1, Math.round(targetSize / sourceAspect));
  } else if (sourceAspect < 1) {
    drawWidth = Math.max(1, Math.round(targetSize * sourceAspect));
  }

  const offsetX = Math.floor((targetSize - drawWidth) / 2);
  const offsetY = Math.floor((targetSize - drawHeight) / 2);

  ctx.drawImage(
    sourceCanvas,
    0,
    0,
    buffer.width,
    buffer.height,
    offsetX,
    offsetY,
    drawWidth,
    drawHeight,
  );

  return canvas;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Failed to encode ICO frame as image/png.'));
      }
    }, 'image/png');
  });
}

/**
 * Packs one or more square PNG payloads into a standards-compliant binary `.ico` buffer.
 */
export function packPngBuffersToIcoBytes(entries: readonly IcoPngEntry[]): Uint8Array {
  if (entries.length === 0) {
    throw new Error('ICO export requires at least one image size.');
  }

  const headerSize = 6;
  const directoryEntrySize = 16;
  const directorySize = entries.length * directoryEntrySize;
  let totalPayloadSize = 0;

  for (const entry of entries) {
    totalPayloadSize += entry.pngData.byteLength;
  }

  const output = new Uint8Array(headerSize + directorySize + totalPayloadSize);
  const view = new DataView(output.buffer);

  // ICONDIR header (6 bytes)
  view.setUint16(0, 0, true); // Reserved
  view.setUint16(2, 1, true); // Type: 1 = ICO
  view.setUint16(4, entries.length, true); // Image count

  let payloadOffset = headerSize + directorySize;

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (!entry) {
      continue;
    }

    const dirOffset = headerSize + i * directoryEntrySize;
    const clampedSize = Math.max(1, Math.min(256, Math.round(entry.size)));
    const dimensionByte = clampedSize === 256 ? 0 : clampedSize;

    view.setUint8(dirOffset + 0, dimensionByte); // Width
    view.setUint8(dirOffset + 1, dimensionByte); // Height
    view.setUint8(dirOffset + 2, 0); // Color palette count (0 for PNG)
    view.setUint8(dirOffset + 3, 0); // Reserved
    view.setUint16(dirOffset + 4, 1, true); // Color planes
    view.setUint16(dirOffset + 6, 32, true); // Bits per pixel
    view.setUint32(dirOffset + 8, entry.pngData.byteLength, true); // Payload size
    view.setUint32(dirOffset + 12, payloadOffset, true); // Payload offset

    output.set(entry.pngData, payloadOffset);
    payloadOffset += entry.pngData.byteLength;
  }

  return output;
}

/**
 * Renders a crisp square preview Data URL representing the `.ico` favicon framing.
 */
export function exportBufferToIcoPreviewDataUrl(
  buffer: PixelBuffer,
  previewSize: number,
  backgroundColor: HexColor | null,
): string {
  const size = Math.max(16, Math.min(256, Math.round(previewSize)));
  const canvas = renderBufferToSquareCanvas(buffer, size, backgroundColor);
  return canvas.toDataURL('image/png');
}

/**
 * Renders one or more square icon frames from `buffer` and packs them into a `.ico` `Blob`.
 */
export async function exportBufferToIcoBlob(
  buffer: PixelBuffer,
  options: IcoExportOptions,
): Promise<Blob> {
  const sizes = normalizeIcoSizes(options.sizes);
  const pngEntries: IcoPngEntry[] = [];

  for (const size of sizes) {
    const canvas = renderBufferToSquareCanvas(buffer, size, options.backgroundColor);
    const pngBlob = await canvasToPngBlob(canvas);
    const arrayBuffer = await pngBlob.arrayBuffer();
    pngEntries.push({
      size,
      pngData: new Uint8Array(arrayBuffer),
    });
  }

  const icoBytes = packPngBuffersToIcoBytes(pngEntries);
  const icoArrayBuffer = icoBytes.buffer.slice(
    icoBytes.byteOffset,
    icoBytes.byteOffset + icoBytes.byteLength,
  ) as ArrayBuffer;
  return new Blob([icoArrayBuffer], { type: 'image/x-icon' });
}
