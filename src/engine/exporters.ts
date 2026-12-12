/**
 * Pure TypeScript PNG, WebP, JPEG, ICO (Favicon), and SVG export utilities.
 * - Raster exports render crisp scaled output via an offscreen HTML5 `<canvas>` with `imageSmoothingEnabled = false`.
 * - ICO export embeds one or more crisp square PNG frames inside a standard ICO binary container.
 * - SVG export excludes transparent pixels and merges contiguous identical hex colors into minimal `<rect>` elements.
 */

import type {
  ExportFormat,
  ExportOptions,
  HexColor,
  IcoExportOptions,
  PixelBuffer,
  PngExportOptions,
  RasterExportOptions,
  SvgColorRect,
  SvgExportOptions,
} from '../types';

export type RasterMimeType = 'image/png' | 'image/webp' | 'image/jpeg';

export interface IcoPngEntry {
  size: number;
  pngData: Uint8Array;
}

export const DEFAULT_ICO_SIZES: readonly number[] = [16, 32, 48];
const DEFAULT_JPEG_BACKGROUND: HexColor = '#ffffff';
const DEFAULT_LOSSY_QUALITY = 0.92;

const FORMAT_EXTENSIONS: Record<ExportFormat, string> = {
  png: '.png',
  svg: '.svg',
  webp: '.webp',
  jpeg: '.jpg',
  ico: '.ico',
};

function normalizeExportScale(scale: number): number {
  if (!Number.isFinite(scale)) {
    return 1;
  }
  return Math.max(1, Math.round(scale));
}

function normalizeQuality(quality: number | undefined): number {
  if (quality === undefined || !Number.isFinite(quality)) {
    return DEFAULT_LOSSY_QUALITY;
  }
  return Math.max(0.1, Math.min(1, quality));
}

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

function escapeXmlAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function ensureFileExtension(filename: string, format: ExportFormat): string {
  const trimmed = filename.trim() || 'pixel-art';
  const extension = FORMAT_EXTENSIONS[format];
  const lower = trimmed.toLowerCase();

  if (format === 'jpeg' && (lower.endsWith('.jpg') || lower.endsWith('.jpeg'))) {
    return trimmed;
  }
  return lower.endsWith(extension) ? trimmed : `${trimmed}${extension}`;
}

/**
 * Merges contiguous runs of identical hex colors horizontally and vertically into
 * minimal `<rect>` descriptors while excluding transparent (`null`) pixels.
 */
export function computeOptimizedSvgRects(buffer: PixelBuffer): SvgColorRect[] {
  const completed: SvgColorRect[] = [];
  let activeRuns = new Map<string, SvgColorRect>();

  for (let y = 0; y < buffer.height; y += 1) {
    const rowOffset = y * buffer.width;
    const nextActiveRuns = new Map<string, SvgColorRect>();
    let x = 0;

    while (x < buffer.width) {
      const color = buffer.pixels[rowOffset + x];
      if (!color) {
        x += 1;
        continue;
      }

      let runEnd = x + 1;
      while (runEnd < buffer.width && buffer.pixels[rowOffset + runEnd] === color) {
        runEnd += 1;
      }

      const runWidth = runEnd - x;
      const runKey = `${x}:${runWidth}:${color}`;
      const existing = activeRuns.get(runKey);

      if (existing) {
        existing.height += 1;
        nextActiveRuns.set(runKey, existing);
        activeRuns.delete(runKey);
      } else {
        nextActiveRuns.set(runKey, {
          x,
          y,
          width: runWidth,
          height: 1,
          color,
        });
      }

      x = runEnd;
    }

    for (const finishedRect of activeRuns.values()) {
      completed.push(finishedRect);
    }
    activeRuns = nextActiveRuns;
  }

  for (const remainingRect of activeRuns.values()) {
    completed.push(remainingRect);
  }

  completed.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));
  return completed;
}

/**
 * Serializes a pixel buffer to a clean, optimized SVG markup string.
 * Transparent pixels are omitted unless an explicit `backgroundColor` is configured.
 * Optionally accepts precomputed `rects` from `computeOptimizedSvgRects` to avoid redundant work.
 */
export function exportBufferToSvgString(
  buffer: PixelBuffer,
  options: SvgExportOptions,
  precomputedRects?: readonly SvgColorRect[],
): string {
  const scale = normalizeExportScale(options.scale);
  const svgWidth = buffer.width * scale;
  const svgHeight = buffer.height * scale;
  const rects = precomputedRects ?? computeOptimizedSvgRects(buffer);

  const lines: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}" shape-rendering="crispEdges">`,
  ];

  if (options.backgroundColor !== null) {
    lines.push(
      `  <rect x="0" y="0" width="${svgWidth}" height="${svgHeight}" fill="${escapeXmlAttribute(options.backgroundColor)}" />`,
    );
  }

  for (const rect of rects) {
    lines.push(
      `  <rect x="${rect.x * scale}" y="${rect.y * scale}" width="${rect.width * scale}" height="${rect.height * scale}" fill="${escapeXmlAttribute(rect.color)}" />`,
    );
  }

  lines.push('</svg>');
  return lines.join('\n');
}

/**
 * Encodes an already-serialized SVG markup string as a Data URL.
 */
export function svgStringToDataUrl(svgMarkup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
}

/**
 * Serializes a pixel buffer to an SVG `Blob` ready for download.
 */
export function exportBufferToSvgBlob(
  buffer: PixelBuffer,
  options: SvgExportOptions,
  precomputedRects?: readonly SvgColorRect[],
): Blob {
  const svgMarkup = exportBufferToSvgString(buffer, options, precomputedRects);
  return new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
}

/**
 * Serializes a pixel buffer to an SVG Data URL (`data:image/svg+xml;charset=utf-8,...`).
 */
export function exportBufferToSvgDataUrl(
  buffer: PixelBuffer,
  options: SvgExportOptions,
  precomputedRects?: readonly SvgColorRect[],
): string {
  return svgStringToDataUrl(exportBufferToSvgString(buffer, options, precomputedRects));
}

function renderBufferToExportCanvas(
  buffer: PixelBuffer,
  options: Pick<RasterExportOptions, 'scale' | 'backgroundColor'>,
): HTMLCanvasElement {
  if (typeof document === 'undefined') {
    throw new Error('Raster export requires a browser DOM environment.');
  }

  const scale = normalizeExportScale(options.scale);
  const canvas = document.createElement('canvas');
  canvas.width = buffer.width * scale;
  canvas.height = buffer.height * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D rendering context for image export.');
  }

  ctx.imageSmoothingEnabled = false;

  if (options.backgroundColor !== null) {
    ctx.fillStyle = options.backgroundColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const rects = computeOptimizedSvgRects(buffer);
  let activeFill: HexColor | null = null;

  for (const rect of rects) {
    if (activeFill !== rect.color) {
      ctx.fillStyle = rect.color;
      activeFill = rect.color;
    }
    ctx.fillRect(rect.x * scale, rect.y * scale, rect.width * scale, rect.height * scale);
  }

  return canvas;
}

function renderBufferToSquareCanvas(
  buffer: PixelBuffer,
  targetSize: number,
  backgroundColor: HexColor | null,
): HTMLCanvasElement {
  if (typeof document === 'undefined') {
    throw new Error('ICO export requires a browser DOM environment.');
  }

  const sourceCanvas = renderBufferToExportCanvas(buffer, {
    scale: 1,
    backgroundColor: null,
  });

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

function encodeCanvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: RasterMimeType,
  quality?: number,
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error(`Failed to encode pixel buffer as ${mimeType}.`));
        }
      },
      mimeType,
      mimeType === 'image/png' ? undefined : normalizeQuality(quality),
    );
  });
}

/**
 * Renders a pixel buffer to an offscreen `<canvas>` and returns a raster Data URL.
 */
export function exportBufferToRasterDataUrl(
  buffer: PixelBuffer,
  mimeType: RasterMimeType,
  options: RasterExportOptions,
): string {
  const effectiveBackground =
    mimeType === 'image/jpeg'
      ? options.backgroundColor ?? DEFAULT_JPEG_BACKGROUND
      : options.backgroundColor;

  const canvas = renderBufferToExportCanvas(buffer, {
    scale: options.scale,
    backgroundColor: effectiveBackground,
  });

  if (mimeType === 'image/png') {
    return canvas.toDataURL('image/png');
  }
  return canvas.toDataURL(mimeType, normalizeQuality(options.quality));
}

/**
 * Renders a pixel buffer to an offscreen `<canvas>` and resolves to a raster `Blob`.
 */
export function exportBufferToRasterBlob(
  buffer: PixelBuffer,
  mimeType: RasterMimeType,
  options: RasterExportOptions,
): Promise<Blob> {
  const effectiveBackground =
    mimeType === 'image/jpeg'
      ? options.backgroundColor ?? DEFAULT_JPEG_BACKGROUND
      : options.backgroundColor;

  const canvas = renderBufferToExportCanvas(buffer, {
    scale: options.scale,
    backgroundColor: effectiveBackground,
  });

  return encodeCanvasToBlob(canvas, mimeType, options.quality);
}

/**
 * Renders a pixel buffer to a PNG Data URL.
 */
export function exportBufferToPngDataUrl(
  buffer: PixelBuffer,
  options: PngExportOptions,
): string {
  return exportBufferToRasterDataUrl(buffer, 'image/png', options);
}

/**
 * Renders a pixel buffer to a PNG `Blob`.
 */
export function exportBufferToPngBlob(
  buffer: PixelBuffer,
  options: PngExportOptions,
): Promise<Blob> {
  return exportBufferToRasterBlob(buffer, 'image/png', options);
}

/**
 * Renders a pixel buffer to a WebP Data URL.
 */
export function exportBufferToWebpDataUrl(
  buffer: PixelBuffer,
  options: RasterExportOptions,
): string {
  return exportBufferToRasterDataUrl(buffer, 'image/webp', options);
}

/**
 * Renders a pixel buffer to a WebP `Blob`.
 */
export function exportBufferToWebpBlob(
  buffer: PixelBuffer,
  options: RasterExportOptions,
): Promise<Blob> {
  return exportBufferToRasterBlob(buffer, 'image/webp', options);
}

/**
 * Renders a pixel buffer to a JPEG Data URL (filling transparent pixels with background color).
 */
export function exportBufferToJpegDataUrl(
  buffer: PixelBuffer,
  options: RasterExportOptions,
): string {
  return exportBufferToRasterDataUrl(buffer, 'image/jpeg', options);
}

/**
 * Renders a pixel buffer to a JPEG `Blob` (filling transparent pixels with background color).
 */
export function exportBufferToJpegBlob(
  buffer: PixelBuffer,
  options: RasterExportOptions,
): Promise<Blob> {
  return exportBufferToRasterBlob(buffer, 'image/jpeg', options);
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
    const pngBlob = await encodeCanvasToBlob(canvas, 'image/png');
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

/**
 * Triggers a browser download for a generated `Blob` with the given filename.
 */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  if (typeof document === 'undefined') {
    throw new Error('File download requires a browser DOM environment.');
  }

  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';

  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 0);
}

/**
 * Triggers a browser download for a Data URL with the given filename.
 */
export function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  if (typeof document === 'undefined') {
    throw new Error('File download requires a browser DOM environment.');
  }

  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = filename;
  anchor.style.display = 'none';

  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

/**
 * Exports a pixel buffer according to `ExportOptions` and triggers a browser file download.
 */
export async function downloadPixelBuffer(
  buffer: PixelBuffer,
  options: ExportOptions,
): Promise<void> {
  const filename = ensureFileExtension(options.filename, options.format);

  switch (options.format) {
    case 'svg': {
      const svgBlob = exportBufferToSvgBlob(buffer, {
        scale: options.scale,
        backgroundColor: options.backgroundColor,
      });
      triggerBlobDownload(svgBlob, filename);
      return;
    }
    case 'png': {
      const pngBlob = await exportBufferToPngBlob(buffer, {
        scale: options.scale,
        backgroundColor: options.backgroundColor,
      });
      triggerBlobDownload(pngBlob, filename);
      return;
    }
    case 'webp': {
      const webpBlob = await exportBufferToWebpBlob(buffer, {
        scale: options.scale,
        backgroundColor: options.backgroundColor,
        quality: options.quality,
      });
      triggerBlobDownload(webpBlob, filename);
      return;
    }
    case 'jpeg': {
      const jpegBlob = await exportBufferToJpegBlob(buffer, {
        scale: options.scale,
        backgroundColor: options.backgroundColor,
        quality: options.quality,
      });
      triggerBlobDownload(jpegBlob, filename);
      return;
    }
    case 'ico': {
      const icoBlob = await exportBufferToIcoBlob(buffer, {
        sizes: options.icoSizes ?? DEFAULT_ICO_SIZES,
        backgroundColor: options.backgroundColor,
      });
      triggerBlobDownload(icoBlob, filename);
      return;
    }
  }
}
