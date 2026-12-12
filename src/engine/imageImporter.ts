/**
 * Pure TypeScript image import and downsampling engine.
 * Converts external images (PNG, JPG, WebP, GIF, SVG, BMP) into a `PixelBuffer`
 * sized between `8x8` and `100x100`, with fit modes, resampling filters,
 * alpha thresholding, and optional median-cut color quantization.
 */

import type {
  ColorLimitOption,
  GridDimensions,
  HexColor,
  ImageFitMode,
  ImageImportOptions,
  PixelBuffer,
  PixelColor,
} from '../types';
import { clampGridSize } from './pixelBuffer';

/**
 * Source and destination rectangle coordinates passed to `CanvasRenderingContext2D.drawImage`.
 */
export interface ImageDrawPlacement {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

interface WeightedColorEntry {
  r: number;
  g: number;
  b: number;
  count: number;
}

interface RgbTriple {
  r: number;
  g: number;
  b: number;
}

function byteToHex(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0');
}

function rgbToHex(r: number, g: number, b: number): HexColor {
  return `#${byteToHex(r)}${byteToHex(g)}${byteToHex(b)}` as HexColor;
}

function clampAlphaThreshold(threshold: number): number {
  if (!Number.isFinite(threshold)) {
    return 128;
  }
  return Math.max(1, Math.min(255, Math.round(threshold)));
}

/**
 * Computes source crop and destination draw coordinates for `contain`, `cover`, or `stretch`.
 */
export function computeDrawPlacement(
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
  fitMode: ImageFitMode,
): ImageDrawPlacement {
  if (
    sourceWidth <= 0 ||
    sourceHeight <= 0 ||
    targetWidth <= 0 ||
    targetHeight <= 0
  ) {
    return {
      sx: 0,
      sy: 0,
      sw: Math.max(0, sourceWidth),
      sh: Math.max(0, sourceHeight),
      dx: 0,
      dy: 0,
      dw: Math.max(0, targetWidth),
      dh: Math.max(0, targetHeight),
    };
  }

  if (fitMode === 'stretch') {
    return {
      sx: 0,
      sy: 0,
      sw: sourceWidth,
      sh: sourceHeight,
      dx: 0,
      dy: 0,
      dw: targetWidth,
      dh: targetHeight,
    };
  }

  const sourceAspect = sourceWidth / sourceHeight;
  const targetAspect = targetWidth / targetHeight;

  if (fitMode === 'contain') {
    let dw = targetWidth;
    let dh = targetHeight;

    if (sourceAspect > targetAspect) {
      dh = targetWidth / sourceAspect;
    } else {
      dw = targetHeight * sourceAspect;
    }

    return {
      sx: 0,
      sy: 0,
      sw: sourceWidth,
      sh: sourceHeight,
      dx: (targetWidth - dw) / 2,
      dy: (targetHeight - dh) / 2,
      dw,
      dh,
    };
  }

  // 'cover': crop source centered to match target aspect ratio.
  let sx = 0;
  let sy = 0;
  let sw = sourceWidth;
  let sh = sourceHeight;

  if (sourceAspect > targetAspect) {
    sw = sourceHeight * targetAspect;
    sx = (sourceWidth - sw) / 2;
  } else {
    sh = sourceWidth / targetAspect;
    sy = (sourceHeight - sh) / 2;
  }

  return {
    sx,
    sy,
    sw,
    sh,
    dx: 0,
    dy: 0,
    dw: targetWidth,
    dh: targetHeight,
  };
}

/**
 * Computes proportional grid dimensions clamped to `[8, 100]` matching a source image aspect ratio.
 */
export function computeProportionalGridSize(
  sourceWidth: number,
  sourceHeight: number,
  maxSide: number,
): GridDimensions {
  const clampedMax = clampGridSize(maxSide);
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    return { width: clampedMax, height: clampedMax };
  }

  if (sourceWidth >= sourceHeight) {
    const proportionalHeight = Math.round((sourceHeight / sourceWidth) * clampedMax);
    return {
      width: clampedMax,
      height: clampGridSize(proportionalHeight),
    };
  }

  const proportionalWidth = Math.round((sourceWidth / sourceHeight) * clampedMax);
  return {
    width: clampGridSize(proportionalWidth),
    height: clampedMax,
  };
}

function getBucketChannelRanges(bucket: readonly WeightedColorEntry[]): {
  rangeR: number;
  rangeG: number;
  rangeB: number;
  maxRange: number;
  widestChannel: 'r' | 'g' | 'b';
} {
  let minR = 255;
  let maxR = 0;
  let minG = 255;
  let maxG = 0;
  let minB = 255;
  let maxB = 0;

  for (const entry of bucket) {
    if (entry.r < minR) minR = entry.r;
    if (entry.r > maxR) maxR = entry.r;
    if (entry.g < minG) minG = entry.g;
    if (entry.g > maxG) maxG = entry.g;
    if (entry.b < minB) minB = entry.b;
    if (entry.b > maxB) maxB = entry.b;
  }

  const rangeR = maxR - minR;
  const rangeG = maxG - minG;
  const rangeB = maxB - minB;

  if (rangeR >= rangeG && rangeR >= rangeB) {
    return { rangeR, rangeG, rangeB, maxRange: rangeR, widestChannel: 'r' };
  }
  if (rangeG >= rangeR && rangeG >= rangeB) {
    return { rangeR, rangeG, rangeB, maxRange: rangeG, widestChannel: 'g' };
  }
  return { rangeR, rangeG, rangeB, maxRange: rangeB, widestChannel: 'b' };
}

/**
 * Generates a reduced RGB palette of at most `maxColors` using weighted median-cut quantization.
 */
function buildMedianCutPalette(
  entries: readonly WeightedColorEntry[],
  maxColors: number,
): RgbTriple[] {
  if (entries.length === 0 || maxColors <= 0) {
    return [];
  }

  if (entries.length <= maxColors) {
    return entries.map((entry) => ({ r: entry.r, g: entry.g, b: entry.b }));
  }

  const buckets: WeightedColorEntry[][] = [[...entries]];

  while (buckets.length < maxColors) {
    let bestBucketIndex = -1;
    let bestScore = -1;

    for (let i = 0; i < buckets.length; i += 1) {
      const bucket = buckets[i];
      if (!bucket || bucket.length <= 1) {
        continue;
      }
      const { maxRange } = getBucketChannelRanges(bucket);
      if (maxRange <= 0) {
        continue;
      }
      let totalWeight = 0;
      for (const item of bucket) {
        totalWeight += item.count;
      }
      const score = maxRange * Math.log2(totalWeight + 1);
      if (score > bestScore) {
        bestScore = score;
        bestBucketIndex = i;
      }
    }

    if (bestBucketIndex === -1) {
      break;
    }

    const bucketToSplit = buckets[bestBucketIndex];
    if (!bucketToSplit) {
      break;
    }

    const { widestChannel } = getBucketChannelRanges(bucketToSplit);
    bucketToSplit.sort((a, b) => a[widestChannel] - b[widestChannel]);

    let totalCount = 0;
    for (const item of bucketToSplit) {
      totalCount += item.count;
    }

    const halfCount = totalCount / 2;
    let runningCount = 0;
    let splitIndex = 1;

    for (let i = 0; i < bucketToSplit.length - 1; i += 1) {
      runningCount += bucketToSplit[i]?.count ?? 0;
      if (runningCount >= halfCount) {
        splitIndex = i + 1;
        break;
      }
    }

    const left = bucketToSplit.slice(0, splitIndex);
    const right = bucketToSplit.slice(splitIndex);

    buckets.splice(bestBucketIndex, 1, left, right);
  }

  return buckets.map((bucket) => {
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let totalCount = 0;

    for (const entry of bucket) {
      sumR += entry.r * entry.count;
      sumG += entry.g * entry.count;
      sumB += entry.b * entry.count;
      totalCount += entry.count;
    }

    if (totalCount === 0) {
      return { r: 0, g: 0, b: 0 };
    }

    return {
      r: Math.round(sumR / totalCount),
      g: Math.round(sumG / totalCount),
      b: Math.round(sumB / totalCount),
    };
  });
}

function findNearestPaletteColor(
  r: number,
  g: number,
  b: number,
  palette: readonly RgbTriple[],
): RgbTriple {
  let nearest = palette[0] ?? { r, g, b };
  let minDistanceSq = Number.POSITIVE_INFINITY;

  for (const candidate of palette) {
    const dr = r - candidate.r;
    const dg = g - candidate.g;
    const db = b - candidate.b;
    const distanceSq = dr * dr + dg * dg + db * db;
    if (distanceSq < minDistanceSq) {
      minDistanceSq = distanceSq;
      nearest = candidate;
    }
  }

  return nearest;
}

/**
 * Converts a flat RGBA byte buffer (`4 * width * height`) into a `PixelBuffer`,
 * applying transparency thresholding and optional median-cut color quantization.
 */
export function rgbaDataToPixelBuffer(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold: number = 128,
  maxColors: ColorLimitOption = 0,
): PixelBuffer {
  const threshold = clampAlphaThreshold(alphaThreshold);
  const pixelCount = width * height;
  const pixels = new Array<PixelColor>(pixelCount).fill(null);

  if (maxColors === 0) {
    for (let i = 0; i < pixelCount; i += 1) {
      const offset = i * 4;
      const a = rgba[offset + 3] ?? 0;
      if (a < threshold) {
        continue;
      }
      const r = rgba[offset] ?? 0;
      const g = rgba[offset + 1] ?? 0;
      const b = rgba[offset + 2] ?? 0;
      pixels[i] = rgbToHex(r, g, b);
    }

    return { width, height, pixels };
  }

  // Build frequency histogram of opaque RGB values for fast quantization.
  const histogram = new Map<number, WeightedColorEntry>();
  const opaqueKeys = new Int32Array(pixelCount);
  opaqueKeys.fill(-1);

  for (let i = 0; i < pixelCount; i += 1) {
    const offset = i * 4;
    const a = rgba[offset + 3] ?? 0;
    if (a < threshold) {
      continue;
    }
    const r = rgba[offset] ?? 0;
    const g = rgba[offset + 1] ?? 0;
    const b = rgba[offset + 2] ?? 0;
    const key = (r << 16) | (g << 8) | b;
    opaqueKeys[i] = key;

    const existing = histogram.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      histogram.set(key, { r, g, b, count: 1 });
    }
  }

  const entries = Array.from(histogram.values());
  const palette = buildMedianCutPalette(entries, maxColors);
  const mappedHexCache = new Map<number, HexColor>();

  for (const [key, entry] of histogram.entries()) {
    const nearest = findNearestPaletteColor(entry.r, entry.g, entry.b, palette);
    mappedHexCache.set(key, rgbToHex(nearest.r, nearest.g, nearest.b));
  }

  for (let i = 0; i < pixelCount; i += 1) {
    const key = opaqueKeys[i];
    if (key === undefined || key < 0) {
      continue;
    }
    pixels[i] = mappedHexCache.get(key) ?? null;
  }

  return { width, height, pixels };
}

/**
 * Downsamples a loaded image source onto an offscreen HTML5 `<canvas>` and converts it
 * into a `PixelBuffer` constrained between `8x8` and `100x100`.
 */
export function importImageToPixelBuffer(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  options: ImageImportOptions,
): PixelBuffer {
  if (typeof document === 'undefined') {
    throw new Error('Image import requires a browser DOM environment.');
  }

  const targetWidth = clampGridSize(options.width);
  const targetHeight = clampGridSize(options.height);

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Failed to acquire 2D rendering context for image import.');
  }

  ctx.clearRect(0, 0, targetWidth, targetHeight);
  const useSmooth = options.samplingMode === 'smooth';
  ctx.imageSmoothingEnabled = useSmooth;
  if (useSmooth) {
    ctx.imageSmoothingQuality = 'high';
  }

  const placement = computeDrawPlacement(
    sourceWidth,
    sourceHeight,
    targetWidth,
    targetHeight,
    options.fitMode,
  );

  ctx.drawImage(
    source,
    placement.sx,
    placement.sy,
    placement.sw,
    placement.sh,
    placement.dx,
    placement.dy,
    placement.dw,
    placement.dh,
  );

  const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
  return rgbaDataToPixelBuffer(
    imageData.data,
    targetWidth,
    targetHeight,
    options.alphaThreshold,
    options.maxColors,
  );
}

/**
 * Loads an image `File` from disk into a decoded `HTMLImageElement`.
 */
export function loadImageElementFromFile(file: File): Promise<HTMLImageElement> {
  if (typeof URL === 'undefined' || typeof Image === 'undefined') {
    return Promise.reject(new Error('Image loading requires a browser environment.'));
  }

  if (file.type && !file.type.startsWith('image/')) {
    return Promise.reject(
      new Error('Unsupported file type. Please choose an image file (PNG, JPG, WebP, GIF, or SVG).'),
    );
  }

  return new Promise<HTMLImageElement>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        reject(new Error('The selected image has invalid dimensions.'));
        return;
      }
      resolve(img);
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to decode the selected image file.'));
    };

    img.src = objectUrl;
  });
}

/**
 * Counts the number of distinct non-transparent hex colors in a pixel buffer.
 */
export function countUniqueBufferColors(buffer: PixelBuffer): number {
  const unique = new Set<HexColor>();
  for (const pixel of buffer.pixels) {
    if (pixel !== null) {
      unique.add(pixel);
    }
  }
  return unique.size;
}
