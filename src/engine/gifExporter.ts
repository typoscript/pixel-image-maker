/**
 * Pure TypeScript Animated GIF89a encoder with transparency support, LZW compression,
 * NETSCAPE2.0 looping, and automatic median-cut quantization when frames exceed 255 colors.
 * Zero React or DOM dependencies for core encoding (`encodeFramesToGifBytes`).
 */

import {
  MAX_FRAME_DURATION_MS,
  MIN_FRAME_DURATION_MS,
} from '../types';
import type {
  AnimationDirection,
  GifExportOptions,
  HexColor,
  PixelBuffer,
} from '../types';
import { buildQuantizedHexLookup } from './colorQuantizer';
import type { WeightedColorEntry } from './colorQuantizer';
import { normalizeHexColor, parseHexRgb } from './colorUtils';
import { trimAndPadPixelBuffer } from './exportTransforms';
import { normalizeExportScale } from './svgExporter';

export const MIN_ANIMATION_FPS = 1;
export const MAX_ANIMATION_FPS = 30;
export const DEFAULT_ANIMATION_FPS = 8;

const MAX_GIF_OPAQUE_COLORS_WITH_ALPHA = 255;
const MAX_GIF_COLORS = 256;
const MAX_LZW_TABLE_SIZE = 4096;

/**
 * Clamps an animation FPS value into `[1, 30]`.
 */
export function clampAnimationFps(fps: number): number {
  if (!Number.isFinite(fps)) {
    return DEFAULT_ANIMATION_FPS;
  }
  return Math.max(MIN_ANIMATION_FPS, Math.min(MAX_ANIMATION_FPS, Math.round(fps)));
}

/**
 * Clamps a custom per-frame duration in milliseconds into `[20, 5000]`.
 */
export function clampFrameDurationMs(durationMs: number): number {
  if (!Number.isFinite(durationMs)) {
    return Math.round(1000 / DEFAULT_ANIMATION_FPS);
  }
  return Math.max(
    MIN_FRAME_DURATION_MS,
    Math.min(MAX_FRAME_DURATION_MS, Math.round(durationMs)),
  );
}

/**
 * Converts FPS into a GIF Graphic Control Extension delay in centiseconds (`1/100s`).
 * Minimum is 2cs (20ms) because browsers clamp 0-1cs delays to 100ms.
 */
export function fpsToGifDelayCentiseconds(fps: number): number {
  const clamped = clampAnimationFps(fps);
  return Math.max(2, Math.round(100 / clamped));
}

/**
 * Converts a frame duration in milliseconds into GIF centiseconds (`>= 2`).
 */
export function msToGifDelayCentiseconds(durationMs: number): number {
  return Math.max(2, Math.round(clampFrameDurationMs(durationMs) / 10));
}

/**
 * Resolves the effective duration in milliseconds for a single frame, preferring
 * an explicit `customDurationMs` override and falling back to the global `fallbackFps`.
 */
export function getEffectiveFrameDurationMs(
  customDurationMs: number | undefined,
  fallbackFps: number,
): number {
  if (customDurationMs !== undefined && Number.isFinite(customDurationMs)) {
    return clampFrameDurationMs(customDurationMs);
  }
  return Math.max(
    MIN_FRAME_DURATION_MS,
    Math.round(1000 / clampAnimationFps(fallbackFps)),
  );
}

/**
 * Builds the ordered frame-index playback sequence for `forward`, `reverse`, or `ping-pong`.
 * For `ping-pong` with 3+ frames, endpoints are not duplicated on turnaround (e.g. 4 frames -> `[0, 1, 2, 3, 2, 1]`).
 */
export function buildPlaybackSequenceIndices(
  frameCount: number,
  direction: AnimationDirection = 'forward',
): number[] {
  if (frameCount <= 0) {
    return [];
  }
  if (frameCount === 1) {
    return [0];
  }

  if (direction === 'reverse') {
    const indices: number[] = [];
    for (let i = frameCount - 1; i >= 0; i -= 1) {
      indices.push(i);
    }
    return indices;
  }

  const indices: number[] = [];
  for (let i = 0; i < frameCount; i += 1) {
    indices.push(i);
  }

  if (direction === 'ping-pong' && frameCount >= 3) {
    for (let i = frameCount - 2; i >= 1; i -= 1) {
      indices.push(i);
    }
  }

  return indices;
}

interface NormalizedAnimationFrames {
  width: number;
  height: number;
  frames: PixelBuffer[];
}

/**
 * Normalizes multi-tab frames into uniform dimensions (optionally trimming each frame
 * and adding uniform padding) by centering smaller frames inside the shared canvas.
 */
export function normalizeAnimationFrames(
  frames: readonly PixelBuffer[],
  trimEachFrame: boolean = false,
  padding: number = 0,
): NormalizedAnimationFrames {
  if (frames.length === 0) {
    return { width: 1, height: 1, frames: [] };
  }

  const processed = frames.map((frame) =>
    trimEachFrame
      ? trimAndPadPixelBuffer(frame, { trimTransparent: true, padding: 0 })
      : frame,
  );

  let maxW = 1;
  let maxH = 1;
  for (const frame of processed) {
    if (frame.width > maxW) maxW = frame.width;
    if (frame.height > maxH) maxH = frame.height;
  }

  const pad = Math.max(0, Math.min(32, Math.trunc(padding)));
  const finalWidth = maxW + pad * 2;
  const finalHeight = maxH + pad * 2;

  const centeredFrames: PixelBuffer[] = processed.map((frame) => {
    const offsetX = pad + Math.floor((maxW - frame.width) / 2);
    const offsetY = pad + Math.floor((maxH - frame.height) / 2);
    const pixels = new Array(finalWidth * finalHeight).fill(null);

    for (let y = 0; y < frame.height; y += 1) {
      for (let x = 0; x < frame.width; x += 1) {
        const color = frame.pixels[y * frame.width + x] ?? null;
        if (color !== null) {
          pixels[(offsetY + y) * finalWidth + (offsetX + x)] = color;
        }
      }
    }

    return {
      width: finalWidth,
      height: finalHeight,
      pixels,
    };
  });

  return {
    width: finalWidth,
    height: finalHeight,
    frames: centeredFrames,
  };
}

interface GifPaletteData {
  /** Flat RGB byte table sized `3 * (1 << colorTableBits)`. */
  rgbTable: Uint8Array;
  colorTableBits: number;
  hasTransparency: boolean;
  transparentIndex: number;
  backgroundIndex: number;
  /** Maps lowercase `#rrggbb` hex color to palette index. */
  hexToIndex: Map<string, number>;
}

function buildGlobalGifPalette(
  frames: readonly PixelBuffer[],
  backgroundColor: HexColor | null,
): GifPaletteData {
  const hasTransparency = backgroundColor === null;
  const histogram = new Map<number, WeightedColorEntry>();
  const hexByPacked = new Map<number, string>();

  const recordHex = (hex: string, weight: number = 1): void => {
    const normalized = normalizeHexColor(hex);
    if (!normalized) {
      return;
    }
    const [r, g, b] = parseHexRgb(normalized);
    const key = (r << 16) | (g << 8) | b;
    const existing = histogram.get(key);
    if (existing) {
      existing.count += weight;
    } else {
      histogram.set(key, { r, g, b, count: weight });
      hexByPacked.set(key, normalized);
    }
  };

  if (backgroundColor !== null) {
    recordHex(backgroundColor, 1);
  }

  for (const frame of frames) {
    for (const pixel of frame.pixels) {
      if (pixel !== null) {
        recordHex(pixel, 1);
      }
    }
  }

  const maxOpaqueColors = hasTransparency
    ? MAX_GIF_OPAQUE_COLORS_WITH_ALPHA
    : MAX_GIF_COLORS;

  const paletteColors: Array<{ r: number; g: number; b: number }> = [];
  const hexToIndex = new Map<string, number>();

  if (hasTransparency) {
    // Reserve index 0 for transparency.
    paletteColors.push({ r: 0, g: 0, b: 0 });
  }

  if (histogram.size <= maxOpaqueColors) {
    for (const [key, entry] of histogram.entries()) {
      const index = paletteColors.length;
      paletteColors.push({ r: entry.r, g: entry.g, b: entry.b });
      const hex = hexByPacked.get(key);
      if (hex) {
        hexToIndex.set(hex, index);
      }
    }
  } else {
    const quantizedLookup = buildQuantizedHexLookup(histogram, maxOpaqueColors);
    const quantizedHexToIndex = new Map<string, number>();

    for (const [key, quantizedHex] of quantizedLookup.entries()) {
      const qLower = quantizedHex.toLowerCase();
      let index = quantizedHexToIndex.get(qLower);
      if (index === undefined) {
        const normalizedQuant = normalizeHexColor(qLower);
        const [r, g, b] = normalizedQuant ? parseHexRgb(normalizedQuant) : [0, 0, 0];
        index = paletteColors.length;
        paletteColors.push({ r, g, b });
        quantizedHexToIndex.set(qLower, index);
      }
      const origHex = hexByPacked.get(key);
      if (origHex) {
        hexToIndex.set(origHex, index);
      }
    }
  }

  // Ensure at least 2 entries in GCT (GIF minimum colorTableBits = 1, LZW minCodeSize >= 2).
  while (paletteColors.length < 2) {
    paletteColors.push({ r: 0, g: 0, b: 0 });
  }

  let colorTableBits = 1;
  while ((1 << colorTableBits) < paletteColors.length && colorTableBits < 8) {
    colorTableBits += 1;
  }

  const tableEntries = 1 << colorTableBits;
  const rgbTable = new Uint8Array(tableEntries * 3);
  for (let i = 0; i < paletteColors.length; i += 1) {
    const color = paletteColors[i]!;
    rgbTable[i * 3] = color.r;
    rgbTable[i * 3 + 1] = color.g;
    rgbTable[i * 3 + 2] = color.b;
  }

  const backgroundIndex =
    backgroundColor !== null
      ? (hexToIndex.get(backgroundColor.toLowerCase()) ?? 0)
      : 0;

  return {
    rgbTable,
    colorTableBits,
    hasTransparency,
    transparentIndex: 0,
    backgroundIndex,
    hexToIndex,
  };
}

function rasterizeScaledIndices(
  frame: PixelBuffer,
  scale: number,
  palette: GifPaletteData,
): Uint8Array {
  const outWidth = frame.width * scale;
  const outHeight = frame.height * scale;
  const indices = new Uint8Array(outWidth * outHeight);
  const emptyIndex = palette.hasTransparency
    ? palette.transparentIndex
    : palette.backgroundIndex;

  for (let y = 0; y < frame.height; y += 1) {
    const srcRow = y * frame.width;
    for (let x = 0; x < frame.width; x += 1) {
      const pixel = frame.pixels[srcRow + x];
      const colorIndex =
        pixel !== null && pixel !== undefined
          ? (palette.hexToIndex.get(pixel.toLowerCase()) ?? emptyIndex)
          : emptyIndex;

      for (let sy = 0; sy < scale; sy += 1) {
        const dstRow = (y * scale + sy) * outWidth + x * scale;
        indices.fill(colorIndex, dstRow, dstRow + scale);
      }
    }
  }

  return indices;
}

/**
 * Standard GIF89a variable-width LZW encoder emitting sub-blocked image data
 * (prefixed with `minCodeSize` and terminated by a `0x00` block terminator).
 */
function encodeLzwImageData(
  indices: Uint8Array,
  minCodeSize: number,
): number[] {
  const output: number[] = [minCodeSize];
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;

  // Map key = (prefix << 8) | suffix -> code
  const dictionary = new Map<number, number>();

  const subBlock: number[] = [];
  let bitBuffer = 0;
  let bitCount = 0;

  const flushSubBlock = (): void => {
    if (subBlock.length === 0) {
      return;
    }
    output.push(subBlock.length);
    for (let i = 0; i < subBlock.length; i += 1) {
      output.push(subBlock[i]!);
    }
    subBlock.length = 0;
  };

  const emitCode = (code: number): void => {
    bitBuffer |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      subBlock.push(bitBuffer & 0xff);
      if (subBlock.length === 255) {
        flushSubBlock();
      }
      bitBuffer >>>= 8;
      bitCount -= 8;
    }
  };

  const resetDictionary = (): void => {
    dictionary.clear();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  emitCode(clearCode);

  if (indices.length > 0) {
    let prefix = indices[0]!;

    for (let i = 1; i < indices.length; i += 1) {
      const suffix = indices[i]!;
      const key = (prefix << 8) | suffix;
      const existing = dictionary.get(key);

      if (existing !== undefined) {
        prefix = existing;
      } else {
        emitCode(prefix);

        if (nextCode < MAX_LZW_TABLE_SIZE) {
          dictionary.set(key, nextCode);
          nextCode += 1;
          if (nextCode > (1 << codeSize) && codeSize < 12) {
            codeSize += 1;
          }
        } else {
          emitCode(clearCode);
          resetDictionary();
        }

        prefix = suffix;
      }
    }

    emitCode(prefix);
  }

  emitCode(eoiCode);

  if (bitCount > 0) {
    subBlock.push(bitBuffer & 0xff);
  }
  flushSubBlock();
  output.push(0x00); // Block terminator

  return output;
}

function pushUint16LE(target: number[], value: number): void {
  target.push(value & 0xff, (value >>> 8) & 0xff);
}

/**
 * Encodes an ordered sequence of `PixelBuffer` frames into a binary GIF89a byte array.
 */
export function encodeFramesToGifBytes(
  frames: readonly PixelBuffer[],
  options: GifExportOptions,
): Uint8Array {
  if (frames.length === 0) {
    throw new Error('At least one frame is required to encode an animated GIF.');
  }

  const scale = normalizeExportScale(options.scale);
  const fallbackDelayCs = fpsToGifDelayCentiseconds(options.fps);
  const direction: AnimationDirection = options.direction ?? 'forward';
  const loopCount =
    options.loopCount !== undefined && Number.isFinite(options.loopCount)
      ? Math.max(0, Math.min(65535, Math.trunc(options.loopCount)))
      : 0;

  const normalized = normalizeAnimationFrames(
    frames,
    Boolean(options.trimEachFrame),
    options.padding ?? 0,
  );
  const sequenceIndices = buildPlaybackSequenceIndices(
    normalized.frames.length,
    direction,
  );
  const canvasWidth = normalized.width * scale;
  const canvasHeight = normalized.height * scale;

  const palette = buildGlobalGifPalette(
    normalized.frames,
    options.backgroundColor,
  );
  const minCodeSize = Math.max(2, palette.colorTableBits);

  const bytes: number[] = [];

  // 1. Header: "GIF89a"
  bytes.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);

  // 2. Logical Screen Descriptor
  pushUint16LE(bytes, canvasWidth);
  pushUint16LE(bytes, canvasHeight);
  // Packed byte: GCT flag (1) | Color Resolution (7 -> 8-bit) | Sort (0) | GCT Size (bits - 1)
  const gctPacked = 0x80 | (0x07 << 4) | ((palette.colorTableBits - 1) & 0x07);
  bytes.push(gctPacked, palette.backgroundIndex, 0x00);

  // 3. Global Color Table
  for (let i = 0; i < palette.rgbTable.length; i += 1) {
    bytes.push(palette.rgbTable[i]!);
  }

  // 4. NETSCAPE2.0 Looping Application Extension (for multi-frame animations)
  if (sequenceIndices.length > 1) {
    bytes.push(
      0x21, 0xff, 0x0b,
      0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30, // "NETSCAPE2.0"
      0x03, 0x01,
    );
    pushUint16LE(bytes, loopCount);
    bytes.push(0x00);
  }

  // 5. Frames: Graphic Control Extension + Image Descriptor + LZW Data
  // Disposal method 2 (restore to background) prevents transparent frame smearing.
  const gcePacked = (2 << 2) | (palette.hasTransparency ? 1 : 0);

  for (const frameIndex of sequenceIndices) {
    const frame = normalized.frames[frameIndex];
    if (!frame) {
      continue;
    }
    const customMs = options.frameDurationsMs?.[frameIndex];
    const frameDelayCs =
      customMs !== undefined && Number.isFinite(customMs)
        ? msToGifDelayCentiseconds(customMs)
        : fallbackDelayCs;

    // Graphic Control Extension
    bytes.push(0x21, 0xf9, 0x04, gcePacked);
    pushUint16LE(bytes, frameDelayCs);
    bytes.push(palette.transparentIndex, 0x00);

    // Image Descriptor
    bytes.push(0x2c);
    pushUint16LE(bytes, 0); // left
    pushUint16LE(bytes, 0); // top
    pushUint16LE(bytes, canvasWidth);
    pushUint16LE(bytes, canvasHeight);
    bytes.push(0x00); // No local color table, non-interlaced

    // LZW compressed pixel indices
    const indices = rasterizeScaledIndices(frame, scale, palette);
    const lzwData = encodeLzwImageData(indices, minCodeSize);
    for (let i = 0; i < lzwData.length; i += 1) {
      bytes.push(lzwData[i]!);
    }
  }

  // 6. GIF Trailer
  bytes.push(0x3b);

  return new Uint8Array(bytes);
}

/**
 * Encodes an array of frames into a downloadable `image/gif` `Blob`.
 */
export function exportFramesToGifBlob(
  frames: readonly PixelBuffer[],
  options: GifExportOptions,
): Blob {
  const bytes = encodeFramesToGifBytes(frames, options);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: 'image/gif' });
}

/**
 * Converts a `Uint8Array` into a base64 `data:image/gif;base64,...` URL for live
 * animated `<img>` previews without requiring object URL lifecycle management.
 */
export function gifBytesToDataUrl(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
    binary += String.fromCharCode(...slice);
  }
  return `data:image/gif;base64,${btoa(binary)}`;
}

/**
 * Encodes an array of frames directly into an animated GIF Data URL.
 */
export function exportFramesToGifDataUrl(
  frames: readonly PixelBuffer[],
  options: GifExportOptions,
): string {
  return gifBytesToDataUrl(encodeFramesToGifBytes(frames, options));
}
