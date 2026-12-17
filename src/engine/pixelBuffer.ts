/**
 * Pure TypeScript pixel buffer management module.
 * Handles creation, cloning, bounds validation, pixel access, resizing, and clearing.
 */

import type { GridDimensions, PixelBuffer, PixelColor, ResizeAnchor } from '../types';
import { MAX_GRID_SIZE, MIN_GRID_SIZE } from '../types';

/**
 * Clamps a grid dimension to the supported integer range `[MIN_GRID_SIZE, MAX_GRID_SIZE]`.
 */
export function clampGridSize(size: number): number {
  if (!Number.isFinite(size)) {
    return MIN_GRID_SIZE;
  }
  const integerSize = Math.round(size);
  return Math.max(MIN_GRID_SIZE, Math.min(MAX_GRID_SIZE, integerSize));
}

/**
 * Creates a new pixel buffer filled with transparent pixels (or an optional initial color).
 */
export function createPixelBuffer(
  width: number,
  height: number,
  fillColor: PixelColor = null,
): PixelBuffer {
  const clampedWidth = clampGridSize(width);
  const clampedHeight = clampGridSize(height);

  return {
    width: clampedWidth,
    height: clampedHeight,
    pixels: new Array<PixelColor>(clampedWidth * clampedHeight).fill(fillColor),
  };
}

/**
 * Creates a copy of a pixel buffer with a newly allocated pixel array.
 */
export function clonePixelBuffer(buffer: PixelBuffer): PixelBuffer {
  return {
    width: buffer.width,
    height: buffer.height,
    pixels: [...buffer.pixels],
  };
}

/**
 * Checks whether `(x, y)` is an integer coordinate inside the bounds of `buffer`.
 */
export function isWithinBounds(buffer: PixelBuffer, x: number, y: number): boolean {
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < buffer.width &&
    y < buffer.height
  );
}

/**
 * Converts `(x, y)` grid coordinates to a flat row-major array index.
 */
export function getPixelIndex(buffer: PixelBuffer, x: number, y: number): number {
  return y * buffer.width + x;
}

/**
 * Reads the pixel color at `(x, y)`, returning `null` if out of bounds or transparent.
 */
export function getPixel(buffer: PixelBuffer, x: number, y: number): PixelColor {
  if (!isWithinBounds(buffer, x, y)) {
    return null;
  }
  return buffer.pixels[getPixelIndex(buffer, x, y)] ?? null;
}

/**
 * Returns a new pixel buffer with `(x, y)` updated to `color`.
 * Returns the original buffer reference if the coordinate is out of bounds or unchanged.
 */
export function setPixel(
  buffer: PixelBuffer,
  x: number,
  y: number,
  color: PixelColor,
): PixelBuffer {
  if (!isWithinBounds(buffer, x, y)) {
    return buffer;
  }

  const index = getPixelIndex(buffer, x, y);
  if (buffer.pixels[index] === color) {
    return buffer;
  }

  const nextPixels = [...buffer.pixels];
  nextPixels[index] = color;

  return {
    width: buffer.width,
    height: buffer.height,
    pixels: nextPixels,
  };
}

/**
 * Returns a new buffer resized to the requested dimensions (clamped to `8..100`)
 * while preserving as much existing pixel data as possible.
 */
export function resizePixelBuffer(
  buffer: PixelBuffer,
  dimensions: GridDimensions,
  anchor: ResizeAnchor = 'top-left',
): PixelBuffer {
  const nextWidth = clampGridSize(dimensions.width);
  const nextHeight = clampGridSize(dimensions.height);

  if (nextWidth === buffer.width && nextHeight === buffer.height) {
    return clonePixelBuffer(buffer);
  }

  const nextBuffer = createPixelBuffer(nextWidth, nextHeight, null);

  const offsetX =
    anchor === 'center' ? Math.floor((nextWidth - buffer.width) / 2) : 0;
  const offsetY =
    anchor === 'center' ? Math.floor((nextHeight - buffer.height) / 2) : 0;

  const srcStartX = Math.max(0, -offsetX);
  const srcStartY = Math.max(0, -offsetY);
  const dstStartX = Math.max(0, offsetX);
  const dstStartY = Math.max(0, offsetY);

  const copyWidth = Math.min(buffer.width - srcStartX, nextWidth - dstStartX);
  const copyHeight = Math.min(buffer.height - srcStartY, nextHeight - dstStartY);

  for (let row = 0; row < copyHeight; row += 1) {
    const srcRowOffset = (srcStartY + row) * buffer.width + srcStartX;
    const dstRowOffset = (dstStartY + row) * nextWidth + dstStartX;

    for (let col = 0; col < copyWidth; col += 1) {
      nextBuffer.pixels[dstRowOffset + col] = buffer.pixels[srcRowOffset + col] ?? null;
    }
  }

  return nextBuffer;
}

/**
 * Clears all pixels in a buffer back to transparent (`null`).
 */
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Crops a pixel buffer to the given integer rectangle, clamping output dimensions
 * into `[MIN_GRID_SIZE, MAX_GRID_SIZE]` (padding right/bottom with transparency if smaller than `8x8`).
 */
export function cropPixelBuffer(
  buffer: PixelBuffer,
  rect: CropRect,
): PixelBuffer {
  const originX = Math.trunc(rect.x);
  const originY = Math.trunc(rect.y);
  const rawWidth = Math.max(1, Math.trunc(rect.width));
  const rawHeight = Math.max(1, Math.trunc(rect.height));

  const nextWidth = clampGridSize(rawWidth);
  const nextHeight = clampGridSize(rawHeight);
  const nextPixels = new Array<PixelColor>(nextWidth * nextHeight).fill(null);

  const copyWidth = Math.min(rawWidth, nextWidth);
  const copyHeight = Math.min(rawHeight, nextHeight);

  for (let y = 0; y < copyHeight; y += 1) {
    const srcY = originY + y;
    if (srcY < 0 || srcY >= buffer.height) {
      continue;
    }
    for (let x = 0; x < copyWidth; x += 1) {
      const srcX = originX + x;
      if (srcX < 0 || srcX >= buffer.width) {
        continue;
      }
      nextPixels[y * nextWidth + x] = buffer.pixels[srcY * buffer.width + srcX] ?? null;
    }
  }

  return {
    width: nextWidth,
    height: nextHeight,
    pixels: nextPixels,
  };
}

export function clearPixelBuffer(buffer: PixelBuffer): PixelBuffer {
  return createPixelBuffer(buffer.width, buffer.height, null);
}

/**
 * Compares two pixel buffers for identical dimensions and pixel values.
 */
export function arePixelBuffersEqual(a: PixelBuffer, b: PixelBuffer): boolean {
  if (a === b) {
    return true;
  }
  if (a.width !== b.width || a.height !== b.height || a.pixels.length !== b.pixels.length) {
    return false;
  }

  for (let i = 0; i < a.pixels.length; i += 1) {
    if (a.pixels[i] !== b.pixels[i]) {
      return false;
    }
  }

  return true;
}

/**
 * Counts the number of non-transparent (`!== null`) pixels in a buffer.
 */
export function countOpaquePixels(buffer: PixelBuffer): number {
  let count = 0;
  for (const pixel of buffer.pixels) {
    if (pixel !== null) {
      count += 1;
    }
  }
  return count;
}

/**
 * Parses and validates user-entered grid width and height strings as whole integers
 * within `[MIN_GRID_SIZE, MAX_GRID_SIZE]`. Returns `null` when invalid.
 */
export function parseGridDimensions(
  widthInput: string,
  heightInput: string,
): GridDimensions | null {
  const widthTrimmed = widthInput.trim();
  const heightTrimmed = heightInput.trim();
  if (widthTrimmed === '' || heightTrimmed === '') {
    return null;
  }

  const width = Number(widthTrimmed);
  const height = Number(heightTrimmed);

  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < MIN_GRID_SIZE ||
    width > MAX_GRID_SIZE ||
    height < MIN_GRID_SIZE ||
    height > MAX_GRID_SIZE
  ) {
    return null;
  }

  return { width, height };
}
