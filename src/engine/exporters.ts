/**
 * Unified pure TypeScript export facade for PNG, WebP, JPEG, ICO, and SVG.
 * Delegates SVG optimization to `svgExporter.ts` and multi-size ICO packing
 * to `icoExporter.ts`, while handling crisp raster rendering and browser downloads.
 */

import type {
  ExportFormat,
  ExportOptions,
  HexColor,
  PixelBuffer,
  PngExportOptions,
  RasterExportOptions,
} from '../types';
import {
  DEFAULT_ANIMATION_FPS,
  MAX_ANIMATION_FPS,
  MIN_ANIMATION_FPS,
  buildPlaybackSequenceIndices,
  clampAnimationFps,
  clampFrameDurationMs,
  encodeFramesToGifBytes,
  exportFramesToGifBlob,
  exportFramesToGifDataUrl,
  fpsToGifDelayCentiseconds,
  getEffectiveFrameDurationMs,
  msToGifDelayCentiseconds,
  normalizeAnimationFrames,
} from './gifExporter';
import {
  DEFAULT_ICO_SIZES,
  exportBufferToIcoBlob,
  exportBufferToIcoPreviewDataUrl,
  packPngBuffersToIcoBytes,
} from './icoExporter';
import type { IcoPngEntry } from './icoExporter';
import {
  computeOptimizedSvgRects,
  exportBufferToSvgBlob,
  exportBufferToSvgDataUrl,
  exportBufferToSvgString,
  normalizeExportScale,
  svgStringToDataUrl,
} from './svgExporter';

export {
  DEFAULT_ANIMATION_FPS,
  DEFAULT_ICO_SIZES,
  MAX_ANIMATION_FPS,
  MIN_ANIMATION_FPS,
  buildPlaybackSequenceIndices,
  clampAnimationFps,
  clampFrameDurationMs,
  computeOptimizedSvgRects,
  encodeFramesToGifBytes,
  exportBufferToIcoBlob,
  exportBufferToIcoPreviewDataUrl,
  exportBufferToSvgBlob,
  exportBufferToSvgDataUrl,
  exportBufferToSvgString,
  exportFramesToGifBlob,
  exportFramesToGifDataUrl,
  fpsToGifDelayCentiseconds,
  getEffectiveFrameDurationMs,
  msToGifDelayCentiseconds,
  normalizeAnimationFrames,
  packPngBuffersToIcoBytes,
  svgStringToDataUrl,
};
export type { IcoPngEntry };

export type RasterMimeType = 'image/png' | 'image/webp' | 'image/jpeg';

const DEFAULT_JPEG_BACKGROUND: HexColor = '#ffffff';
const DEFAULT_LOSSY_QUALITY = 0.92;

const FORMAT_EXTENSIONS: Record<ExportFormat, string> = {
  png: '.png',
  svg: '.svg',
  webp: '.webp',
  jpeg: '.jpg',
  ico: '.ico',
};

function normalizeQuality(quality: number | undefined): number {
  if (quality === undefined || !Number.isFinite(quality)) {
    return DEFAULT_LOSSY_QUALITY;
  }
  return Math.max(0.1, Math.min(1, quality));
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
    ctx.fillRect(
      rect.x * scale,
      rect.y * scale,
      rect.width * scale,
      rect.height * scale,
    );
  }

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

function resolveRasterBackground(
  mimeType: RasterMimeType,
  backgroundColor: HexColor | null,
): HexColor | null {
  return mimeType === 'image/jpeg'
    ? backgroundColor ?? DEFAULT_JPEG_BACKGROUND
    : backgroundColor;
}

/**
 * Renders a pixel buffer to an offscreen `<canvas>` and returns a raster Data URL.
 */
export function exportBufferToRasterDataUrl(
  buffer: PixelBuffer,
  mimeType: RasterMimeType,
  options: RasterExportOptions,
): string {
  const canvas = renderBufferToExportCanvas(buffer, {
    scale: options.scale,
    backgroundColor: resolveRasterBackground(mimeType, options.backgroundColor),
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
  const canvas = renderBufferToExportCanvas(buffer, {
    scale: options.scale,
    backgroundColor: resolveRasterBackground(mimeType, options.backgroundColor),
  });

  return encodeCanvasToBlob(canvas, mimeType, options.quality);
}

/** Renders a pixel buffer to a PNG Data URL. */
export function exportBufferToPngDataUrl(
  buffer: PixelBuffer,
  options: PngExportOptions,
): string {
  return exportBufferToRasterDataUrl(buffer, 'image/png', options);
}

/** Renders a pixel buffer to a PNG `Blob`. */
export function exportBufferToPngBlob(
  buffer: PixelBuffer,
  options: PngExportOptions,
): Promise<Blob> {
  return exportBufferToRasterBlob(buffer, 'image/png', options);
}

/** Renders a pixel buffer to a WebP Data URL. */
export function exportBufferToWebpDataUrl(
  buffer: PixelBuffer,
  options: RasterExportOptions,
): string {
  return exportBufferToRasterDataUrl(buffer, 'image/webp', options);
}

/** Renders a pixel buffer to a WebP `Blob`. */
export function exportBufferToWebpBlob(
  buffer: PixelBuffer,
  options: RasterExportOptions,
): Promise<Blob> {
  return exportBufferToRasterBlob(buffer, 'image/webp', options);
}

/** Renders a pixel buffer to a JPEG Data URL. */
export function exportBufferToJpegDataUrl(
  buffer: PixelBuffer,
  options: RasterExportOptions,
): string {
  return exportBufferToRasterDataUrl(buffer, 'image/jpeg', options);
}

/** Renders a pixel buffer to a JPEG `Blob`. */
export function exportBufferToJpegBlob(
  buffer: PixelBuffer,
  options: RasterExportOptions,
): Promise<Blob> {
  return exportBufferToRasterBlob(buffer, 'image/jpeg', options);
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
