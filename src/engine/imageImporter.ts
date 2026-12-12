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
import { buildQuantizedHexLookup } from './colorQuantizer';
import type { WeightedColorEntry } from './colorQuantizer';
import { rgbToHex } from './colorUtils';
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
      pixels[i] = rgbToHex(
        rgba[offset] ?? 0,
        rgba[offset + 1] ?? 0,
        rgba[offset + 2] ?? 0,
      );
    }

    return { width, height, pixels };
  }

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

  const mappedHexCache = buildQuantizedHexLookup(histogram, maxColors);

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

  const lowerName = file.name.toLowerCase();
  const isKnownImageExtension = /\.(png|jpe?g|webp|gif|svg|bmp|ico|avif)$/.test(
    lowerName,
  );

  if (file.type && !file.type.startsWith('image/') && !isKnownImageExtension) {
    return Promise.reject(
      new Error(
        'Unsupported file type. Please choose an image file (PNG, JPG, WebP, GIF, SVG, BMP, ICO, or AVIF).',
      ),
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
