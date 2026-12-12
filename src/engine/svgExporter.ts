/**
 * Pure TypeScript optimized SVG export utilities.
 * Excludes transparent pixels and merges contiguous identical hex colors
 * horizontally and vertically into minimal `<rect>` elements.
 */

import type { PixelBuffer, SvgColorRect, SvgExportOptions } from '../types';

/**
 * Normalizes an export scale multiplier to a positive integer (`>= 1`).
 */
export function normalizeExportScale(scale: number): number {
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
