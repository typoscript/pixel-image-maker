/**
 * Pure TypeScript PNG and SVG export utilities.
 * - PNG export renders crisp scaled output via an offscreen HTML5 `<canvas>` with `imageSmoothingEnabled = false`.
 * - SVG export excludes transparent pixels and merges contiguous identical hex colors into minimal `<rect>` elements.
 */

import type {
  ExportOptions,
  HexColor,
  PixelBuffer,
  PngExportOptions,
  SvgColorRect,
  SvgExportOptions,
} from '../types';

function normalizeExportScale(scale: number): number {
  if (!Number.isFinite(scale)) {
    return 1;
  }
  return Math.max(1, Math.round(scale));
}

function escapeXmlAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function ensureFileExtension(filename: string, extension: '.png' | '.svg'): string {
  const trimmed = filename.trim() || 'pixel-art';
  return trimmed.toLowerCase().endsWith(extension) ? trimmed : `${trimmed}${extension}`;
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

/**
 * Renders a pixel buffer onto an offscreen HTML5 `<canvas>` for crisp PNG export.
 */
function renderBufferToExportCanvas(
  buffer: PixelBuffer,
  options: PngExportOptions,
): HTMLCanvasElement {
  if (typeof document === 'undefined') {
    throw new Error('PNG export requires a browser DOM environment.');
  }

  const scale = normalizeExportScale(options.scale);
  const canvas = document.createElement('canvas');
  canvas.width = buffer.width * scale;
  canvas.height = buffer.height * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D rendering context for PNG export.');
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

/**
 * Renders a pixel buffer to an offscreen `<canvas>` and returns a PNG Data URL.
 */
export function exportBufferToPngDataUrl(
  buffer: PixelBuffer,
  options: PngExportOptions,
): string {
  const canvas = renderBufferToExportCanvas(buffer, options);
  return canvas.toDataURL('image/png');
}

/**
 * Renders a pixel buffer to an offscreen `<canvas>` and resolves to a PNG `Blob`.
 */
export function exportBufferToPngBlob(
  buffer: PixelBuffer,
  options: PngExportOptions,
): Promise<Blob> {
  const canvas = renderBufferToExportCanvas(buffer, options);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Failed to encode pixel buffer as PNG blob.'));
      }
    }, 'image/png');
  });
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
  if (options.format === 'svg') {
    const svgBlob = exportBufferToSvgBlob(buffer, {
      scale: options.scale,
      backgroundColor: options.backgroundColor,
    });
    triggerBlobDownload(svgBlob, ensureFileExtension(options.filename, '.svg'));
    return;
  }

  const pngBlob = await exportBufferToPngBlob(buffer, {
    scale: options.scale,
    backgroundColor: options.backgroundColor,
  });
  triggerBlobDownload(pngBlob, ensureFileExtension(options.filename, '.png'));
}
