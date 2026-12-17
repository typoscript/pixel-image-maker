/**
 * Pure TypeScript GIF87a / GIF89a binary decoder supporting multi-frame animations,
 * Global & Local Color Tables, variable-width LZW decompression, 4-pass interlacing,
 * transparent color indices, and GIF disposal methods (0, 1, 2, 3).
 *
 * Zero React or external library dependencies.
 */

import type { ImageImportOptions, PixelBuffer } from '../types';
import { computeDrawPlacement, rgbaDataToPixelBuffer } from './imageImporter';
import { clampGridSize } from './pixelBuffer';

/** Maximum number of animation frames decoded from a single GIF to guard browser memory. */
export const MAX_IMPORT_FRAMES = 64;

export interface DecodedGifFrame {
  width: number;
  height: number;
  /** Composited full-frame RGBA bytes (`width * height * 4`). */
  rgba: Uint8ClampedArray;
  /** Frame display duration in milliseconds. */
  delayMs: number;
}

export interface DecodedGifAnimation {
  width: number;
  height: number;
  frames: DecodedGifFrame[];
  /** Estimated playback rate in FPS (`1..30`) derived from average frame delay. */
  estimatedFps: number;
  /** True if the source GIF had more frames than `MAX_IMPORT_FRAMES`. */
  truncated: boolean;
}

/**
 * Checks whether raw file bytes begin with a valid `GIF87a` or `GIF89a` header.
 */
export function isGifBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 6) {
    return false;
  }
  const header =
    String.fromCharCode(bytes[0] ?? 0) +
    String.fromCharCode(bytes[1] ?? 0) +
    String.fromCharCode(bytes[2] ?? 0) +
    String.fromCharCode(bytes[3] ?? 0) +
    String.fromCharCode(bytes[4] ?? 0) +
    String.fromCharCode(bytes[5] ?? 0);
  return header === 'GIF87a' || header === 'GIF89a';
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);
}

/**
 * Skips a sequence of GIF data sub-blocks starting at `offset`, returning the next offset.
 */
function skipSubBlocks(bytes: Uint8Array, startOffset: number): number {
  let offset = startOffset;
  while (offset < bytes.length) {
    const blockSize = bytes[offset] ?? 0;
    offset += 1;
    if (blockSize === 0) {
      break;
    }
    offset += blockSize;
  }
  return Math.min(offset, bytes.length);
}

/**
 * Concatenates a sequence of GIF data sub-blocks into a contiguous `Uint8Array`.
 */
function readSubBlocks(
  bytes: Uint8Array,
  startOffset: number,
): { data: Uint8Array; nextOffset: number } {
  const chunks: Uint8Array[] = [];
  let totalLength = 0;
  let offset = startOffset;

  while (offset < bytes.length) {
    const blockSize = bytes[offset] ?? 0;
    offset += 1;
    if (blockSize === 0) {
      break;
    }
    const end = Math.min(offset + blockSize, bytes.length);
    const slice = bytes.subarray(offset, end);
    chunks.push(slice);
    totalLength += slice.length;
    offset = end;
  }

  const merged = new Uint8Array(totalLength);
  let writePos = 0;
  for (const chunk of chunks) {
    merged.set(chunk, writePos);
    writePos += chunk.length;
  }

  return { data: merged, nextOffset: offset };
}

/**
 * Decompresses variable-width GIF LZW stream bytes into `pixelCount` palette indices.
 */
export function decodeGifLzw(
  lzwMinCodeSize: number,
  compressedData: Uint8Array,
  pixelCount: number,
): Uint8Array {
  const output = new Uint8Array(pixelCount);
  if (lzwMinCodeSize < 2 || lzwMinCodeSize > 11 || pixelCount <= 0) {
    return output;
  }

  const clearCode = 1 << lzwMinCodeSize;
  const eoiCode = clearCode + 1;
  const maxTableSize = 4096;

  const prefix = new Int32Array(maxTableSize);
  const suffix = new Uint8Array(maxTableSize);
  const pixelStack = new Uint8Array(maxTableSize + 1);

  for (let i = 0; i < clearCode; i += 1) {
    prefix[i] = -1;
    suffix[i] = i;
  }

  let codeSize = lzwMinCodeSize + 1;
  let codeMask = (1 << codeSize) - 1;
  let availableCode = eoiCode + 1;
  let prevCode = -1;
  let firstPixel = 0;

  let bitBuffer = 0;
  let bitsInBuffer = 0;
  let byteOffset = 0;
  let outIndex = 0;

  const readNextCode = (): number => {
    while (bitsInBuffer < codeSize) {
      if (byteOffset >= compressedData.length) {
        return eoiCode;
      }
      bitBuffer |= (compressedData[byteOffset] ?? 0) << bitsInBuffer;
      byteOffset += 1;
      bitsInBuffer += 8;
    }
    const code = bitBuffer & codeMask;
    bitBuffer >>>= codeSize;
    bitsInBuffer -= codeSize;
    return code;
  };

  while (outIndex < pixelCount) {
    const code = readNextCode();
    if (code === eoiCode) {
      break;
    }

    if (code === clearCode) {
      codeSize = lzwMinCodeSize + 1;
      codeMask = (1 << codeSize) - 1;
      availableCode = eoiCode + 1;
      prevCode = -1;
      continue;
    }

    if (prevCode === -1) {
      if (code < clearCode) {
        output[outIndex] = code;
        outIndex += 1;
        prevCode = code;
        firstPixel = code;
      }
      continue;
    }

    let currentCode = code;
    let stackTop = 0;

    if (currentCode >= availableCode) {
      if (currentCode > availableCode) {
        break;
      }
      pixelStack[stackTop] = firstPixel;
      stackTop += 1;
      currentCode = prevCode;
    }

    while (currentCode >= clearCode) {
      if (stackTop >= maxTableSize) {
        break;
      }
      pixelStack[stackTop] = suffix[currentCode] ?? 0;
      stackTop += 1;
      currentCode = prefix[currentCode] ?? 0;
    }

    firstPixel = suffix[currentCode] ?? 0;
    pixelStack[stackTop] = firstPixel;
    stackTop += 1;

    if (availableCode < maxTableSize) {
      prefix[availableCode] = prevCode;
      suffix[availableCode] = firstPixel;
      availableCode += 1;
      if (availableCode === codeMask + 1 && codeSize < 12) {
        codeSize += 1;
        codeMask = (1 << codeSize) - 1;
      }
    }

    prevCode = code;

    while (stackTop > 0 && outIndex < pixelCount) {
      stackTop -= 1;
      output[outIndex] = pixelStack[stackTop] ?? 0;
      outIndex += 1;
    }
  }

  return output;
}

const INTERLACE_STARTS = [0, 4, 2, 1] as const;
const INTERLACE_STEPS = [8, 8, 4, 2] as const;

function deinterlaceIndices(
  indices: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  const result = new Uint8Array(width * height);
  let srcRow = 0;

  for (let pass = 0; pass < 4; pass += 1) {
    const start = INTERLACE_STARTS[pass] ?? 0;
    const step = INTERLACE_STEPS[pass] ?? 1;
    for (let dstRow = start; dstRow < height; dstRow += step) {
      if (srcRow >= height) {
        break;
      }
      const srcOffset = srcRow * width;
      const dstOffset = dstRow * width;
      result.set(indices.subarray(srcOffset, srcOffset + width), dstOffset);
      srcRow += 1;
    }
  }

  return result;
}

/**
 * Decodes a binary GIF87a/GIF89a byte buffer into composited RGBA animation frames.
 */
export function decodeGifBytes(
  bytes: Uint8Array,
  maxFrames: number = MAX_IMPORT_FRAMES,
): DecodedGifAnimation {
  if (!isGifBytes(bytes)) {
    throw new Error('Invalid GIF header.');
  }
  if (bytes.length < 13) {
    throw new Error('Truncated GIF logical screen descriptor.');
  }

  const width = readUint16LE(bytes, 6);
  const height = readUint16LE(bytes, 8);
  if (width <= 0 || height <= 0) {
    throw new Error('GIF has invalid canvas dimensions.');
  }

  const packed = bytes[10] ?? 0;
  const hasGlobalColorTable = (packed & 0x80) !== 0;
  const globalColorCount = 1 << ((packed & 0x07) + 1);
  let offset = 13;

  let globalColorTable: Uint8Array | null = null;
  if (hasGlobalColorTable) {
    const tableByteLength = globalColorCount * 3;
    if (offset + tableByteLength > bytes.length) {
      throw new Error('Truncated GIF global color table.');
    }
    globalColorTable = bytes.subarray(offset, offset + tableByteLength);
    offset += tableByteLength;
  }

  const screenRgba = new Uint8ClampedArray(width * height * 4);
  const frames: DecodedGifFrame[] = [];
  let truncated = false;

  // Graphic Control Extension state (applies to the next image descriptor)
  let disposalMethod = 0;
  let hasTransparency = false;
  let transparentColorIndex = 0;
  let delayMs = 100;

  while (offset < bytes.length) {
    const introducer = bytes[offset] ?? 0x3b;
    offset += 1;

    if (introducer === 0x3b) {
      // GIF Trailer
      break;
    }

    if (introducer === 0x21) {
      // Extension block
      if (offset >= bytes.length) {
        break;
      }
      const label = bytes[offset] ?? 0;
      offset += 1;

      if (label === 0xf9) {
        // Graphic Control Extension
        const blockSize = bytes[offset] ?? 0;
        if (blockSize >= 4 && offset + 1 + blockSize <= bytes.length) {
          const gcePacked = bytes[offset + 1] ?? 0;
          disposalMethod = (gcePacked >> 2) & 0x07;
          hasTransparency = (gcePacked & 0x01) !== 0;
          const delayCs = readUint16LE(bytes, offset + 2);
          delayMs = delayCs > 0 ? delayCs * 10 : 100;
          transparentColorIndex = bytes[offset + 4] ?? 0;
        }
        offset = skipSubBlocks(bytes, offset);
      } else {
        offset = skipSubBlocks(bytes, offset);
      }
      continue;
    }

    if (introducer === 0x2c) {
      // Image Descriptor
      if (offset + 9 > bytes.length) {
        break;
      }
      const frameLeft = readUint16LE(bytes, offset);
      const frameTop = readUint16LE(bytes, offset + 2);
      const frameWidth = readUint16LE(bytes, offset + 4);
      const frameHeight = readUint16LE(bytes, offset + 6);
      const imgPacked = bytes[offset + 8] ?? 0;
      offset += 9;

      const hasLocalColorTable = (imgPacked & 0x80) !== 0;
      const interlaced = (imgPacked & 0x40) !== 0;
      const localColorCount = 1 << ((imgPacked & 0x07) + 1);

      let colorTable = globalColorTable;
      if (hasLocalColorTable) {
        const localTableBytes = localColorCount * 3;
        if (offset + localTableBytes > bytes.length) {
          break;
        }
        colorTable = bytes.subarray(offset, offset + localTableBytes);
        offset += localTableBytes;
      }

      if (offset >= bytes.length) {
        break;
      }
      const lzwMinCodeSize = bytes[offset] ?? 0;
      offset += 1;

      const { data: compressedData, nextOffset } = readSubBlocks(bytes, offset);
      offset = nextOffset;

      if (frames.length >= maxFrames) {
        truncated = true;
        break;
      }

      const previousScreen =
        disposalMethod === 3 ? new Uint8ClampedArray(screenRgba) : null;

      if (frameWidth > 0 && frameHeight > 0 && colorTable) {
        const rawIndices = decodeGifLzw(
          lzwMinCodeSize,
          compressedData,
          frameWidth * frameHeight,
        );
        const indices = interlaced
          ? deinterlaceIndices(rawIndices, frameWidth, frameHeight)
          : rawIndices;

        for (let fy = 0; fy < frameHeight; fy += 1) {
          const dstY = frameTop + fy;
          if (dstY < 0 || dstY >= height) {
            continue;
          }
          const srcRowOffset = fy * frameWidth;
          const dstRowOffset = dstY * width;

          for (let fx = 0; fx < frameWidth; fx += 1) {
            const dstX = frameLeft + fx;
            if (dstX < 0 || dstX >= width) {
              continue;
            }
            const colorIndex = indices[srcRowOffset + fx] ?? 0;
            if (hasTransparency && colorIndex === transparentColorIndex) {
              continue;
            }
            const rgbOffset = colorIndex * 3;
            if (rgbOffset + 2 >= colorTable.length) {
              continue;
            }
            const rgbaOffset = (dstRowOffset + dstX) * 4;
            screenRgba[rgbaOffset] = colorTable[rgbOffset] ?? 0;
            screenRgba[rgbaOffset + 1] = colorTable[rgbOffset + 1] ?? 0;
            screenRgba[rgbaOffset + 2] = colorTable[rgbOffset + 2] ?? 0;
            screenRgba[rgbaOffset + 3] = 255;
          }
        }
      }

      frames.push({
        width,
        height,
        rgba: new Uint8ClampedArray(screenRgba),
        delayMs,
      });

      // Apply disposal method for subsequent frames
      if (disposalMethod === 2) {
        for (let fy = 0; fy < frameHeight; fy += 1) {
          const dstY = frameTop + fy;
          if (dstY < 0 || dstY >= height) {
            continue;
          }
          const dstRowOffset = dstY * width;
          for (let fx = 0; fx < frameWidth; fx += 1) {
            const dstX = frameLeft + fx;
            if (dstX < 0 || dstX >= width) {
              continue;
            }
            const rgbaOffset = (dstRowOffset + dstX) * 4;
            screenRgba[rgbaOffset] = 0;
            screenRgba[rgbaOffset + 1] = 0;
            screenRgba[rgbaOffset + 2] = 0;
            screenRgba[rgbaOffset + 3] = 0;
          }
        }
      } else if (disposalMethod === 3 && previousScreen) {
        screenRgba.set(previousScreen);
      }

      // Reset GCE state for next frame
      disposalMethod = 0;
      hasTransparency = false;
      transparentColorIndex = 0;
      delayMs = 100;
      continue;
    }

    // Unknown byte — stop safely
    break;
  }

  if (frames.length === 0) {
    throw new Error('No image frames found in GIF file.');
  }

  const totalDelayMs = frames.reduce((sum, frame) => sum + Math.max(20, frame.delayMs), 0);
  const avgDelayMs = totalDelayMs / frames.length;
  const estimatedFps = Math.max(1, Math.min(30, Math.round(1000 / avgDelayMs)));

  return {
    width,
    height,
    frames,
    estimatedFps,
    truncated,
  };
}

/**
 * Pure nearest-neighbor RGBA resampling (works in both browser and headless Node tests).
 */
function resampleRgbaNearest(
  sourceRgba: Uint8ClampedArray,
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
  fitMode: ImageImportOptions['fitMode'],
): Uint8ClampedArray {
  if (
    sourceWidth === targetWidth &&
    sourceHeight === targetHeight &&
    fitMode === 'stretch'
  ) {
    return sourceRgba;
  }

  const placement = computeDrawPlacement(
    sourceWidth,
    sourceHeight,
    targetWidth,
    targetHeight,
    fitMode,
  );
  const out = new Uint8ClampedArray(targetWidth * targetHeight * 4);
  if (placement.dw <= 0 || placement.dh <= 0) {
    return out;
  }

  for (let y = 0; y < targetHeight; y += 1) {
    const py = y + 0.5;
    if (py < placement.dy || py >= placement.dy + placement.dh) {
      continue;
    }
    const normY = (py - placement.dy) / placement.dh;
    const sy = Math.min(
      sourceHeight - 1,
      Math.max(0, Math.floor(placement.sy + normY * placement.sh)),
    );
    const srcRow = sy * sourceWidth;
    const dstRow = y * targetWidth;

    for (let x = 0; x < targetWidth; x += 1) {
      const px = x + 0.5;
      if (px < placement.dx || px >= placement.dx + placement.dw) {
        continue;
      }
      const normX = (px - placement.dx) / placement.dw;
      const sx = Math.min(
        sourceWidth - 1,
        Math.max(0, Math.floor(placement.sx + normX * placement.sw)),
      );
      const srcOffset = (srcRow + sx) * 4;
      const dstOffset = (dstRow + x) * 4;
      out[dstOffset] = sourceRgba[srcOffset] ?? 0;
      out[dstOffset + 1] = sourceRgba[srcOffset + 1] ?? 0;
      out[dstOffset + 2] = sourceRgba[srcOffset + 2] ?? 0;
      out[dstOffset + 3] = sourceRgba[srcOffset + 3] ?? 0;
    }
  }

  return out;
}

/**
 * Converts a decoded GIF RGBA frame into a `PixelBuffer` using the requested
 * target dimensions, fit mode, sampling filter, alpha threshold, and color limit.
 */
export function convertDecodedGifFrameToPixelBuffer(
  frame: DecodedGifFrame,
  options: ImageImportOptions,
): PixelBuffer {
  const targetWidth = clampGridSize(options.width);
  const targetHeight = clampGridSize(options.height);

  // Fast exact/nearest path (also works without DOM for unit testing)
  if (
    options.samplingMode === 'nearest' ||
    typeof document === 'undefined' ||
    (frame.width === targetWidth && frame.height === targetHeight)
  ) {
    const resampled = resampleRgbaNearest(
      frame.rgba,
      frame.width,
      frame.height,
      targetWidth,
      targetHeight,
      options.fitMode,
    );
    return rgbaDataToPixelBuffer(
      resampled,
      targetWidth,
      targetHeight,
      options.alphaThreshold,
      options.maxColors,
    );
  }

  // Smooth browser downsampling via offscreen <canvas>
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = frame.width;
  srcCanvas.height = frame.height;
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) {
    const fallback = resampleRgbaNearest(
      frame.rgba,
      frame.width,
      frame.height,
      targetWidth,
      targetHeight,
      options.fitMode,
    );
    return rgbaDataToPixelBuffer(
      fallback,
      targetWidth,
      targetHeight,
      options.alphaThreshold,
      options.maxColors,
    );
  }

  const imageData = srcCtx.createImageData(frame.width, frame.height);
  imageData.data.set(frame.rgba);
  srcCtx.putImageData(imageData, 0, 0);

  const dstCanvas = document.createElement('canvas');
  dstCanvas.width = targetWidth;
  dstCanvas.height = targetHeight;
  const dstCtx = dstCanvas.getContext('2d', { willReadFrequently: true });
  if (!dstCtx) {
    throw new Error('Failed to acquire 2D context for GIF frame downsampling.');
  }

  dstCtx.clearRect(0, 0, targetWidth, targetHeight);
  dstCtx.imageSmoothingEnabled = true;
  dstCtx.imageSmoothingQuality = 'high';

  const placement = computeDrawPlacement(
    frame.width,
    frame.height,
    targetWidth,
    targetHeight,
    options.fitMode,
  );
  dstCtx.drawImage(
    srcCanvas,
    placement.sx,
    placement.sy,
    placement.sw,
    placement.sh,
    placement.dx,
    placement.dy,
    placement.dw,
    placement.dh,
  );

  const dstData = dstCtx.getImageData(0, 0, targetWidth, targetHeight);
  return rgbaDataToPixelBuffer(
    dstData.data,
    targetWidth,
    targetHeight,
    options.alphaThreshold,
    options.maxColors,
  );
}

/**
 * Attempts to decode an uploaded `File` as a GIF animation.
 * Returns `null` if the file is not a GIF; throws if it is a corrupted GIF.
 */
export async function tryDecodeGifFile(
  file: File,
): Promise<DecodedGifAnimation | null> {
  const lower = file.name.toLowerCase();
  const maybeGif = file.type === 'image/gif' || lower.endsWith('.gif');
  if (!maybeGif) {
    return null;
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  if (!isGifBytes(bytes)) {
    return null;
  }

  return decodeGifBytes(bytes);
}
