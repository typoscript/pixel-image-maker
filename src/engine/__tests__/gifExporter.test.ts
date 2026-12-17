import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ANIMATION_FPS,
  buildPlaybackSequenceIndices,
  clampAnimationFps,
  encodeFramesToGifBytes,
  exportFramesToGifDataUrl,
  fpsToGifDelayCentiseconds,
  getEffectiveFrameDurationMs,
  normalizeAnimationFrames,
} from '../gifExporter';
import { decodeGifBytes } from '../gifImporter';
import { createPixelBuffer, getPixel, setPixel } from '../pixelBuffer';

/**
 * Minimal GIF LZW decoder used in tests to verify every encoded frame decodes
 * back to the exact expected color-table pixel indices without corruption.
 */
function decodeLzwSubBlocks(
  bytes: Uint8Array,
  startOffset: number,
  expectedLength: number,
): { indices: number[]; nextOffset: number } {
  const minCodeSize = bytes[startOffset]!;
  let pos = startOffset + 1;
  const compressed: number[] = [];
  while (pos < bytes.length) {
    const blockLen = bytes[pos]!;
    pos += 1;
    if (blockLen === 0) {
      break;
    }
    for (let i = 0; i < blockLen; i += 1) {
      compressed.push(bytes[pos + i]!);
    }
    pos += blockLen;
  }

  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let bitPos = 0;

  const readCode = (): number => {
    let value = 0;
    for (let i = 0; i < codeSize; i += 1) {
      const byteIndex = Math.floor((bitPos + i) / 8);
      const bitIndex = (bitPos + i) % 8;
      const bit = ((compressed[byteIndex] ?? 0) >>> bitIndex) & 1;
      value |= bit << i;
    }
    bitPos += codeSize;
    return value;
  };

  let table: number[][] = [];
  const resetTable = (): void => {
    table = [];
    for (let i = 0; i < clearCode; i += 1) {
      table.push([i]);
    }
    table.push([]); // clearCode
    table.push([]); // eoiCode
    codeSize = minCodeSize + 1;
  };

  resetTable();
  const output: number[] = [];
  let prevEntry: number[] | null = null;

  while (output.length < expectedLength) {
    const code = readCode();
    if (code === clearCode) {
      resetTable();
      prevEntry = null;
      continue;
    }
    if (code === eoiCode) {
      break;
    }

    let entry: number[];
    if (code < table.length) {
      entry = table[code]!;
    } else if (code === table.length && prevEntry !== null) {
      entry = [...prevEntry, prevEntry[0]!];
    } else {
      throw new Error(`Invalid LZW code ${code} (table size ${table.length})`);
    }

    output.push(...entry);

    if (prevEntry !== null && table.length < 4096) {
      table.push([...prevEntry, entry[0]!]);
      if (table.length === 1 << codeSize && codeSize < 12) {
        codeSize += 1;
      }
    }
    prevEntry = entry;
  }

  return { indices: output, nextOffset: pos };
}

describe('gifExporter', () => {
  it('clamps FPS values and converts them to centisecond GIF delays', () => {
    expect(clampAnimationFps(Number.NaN)).toBe(DEFAULT_ANIMATION_FPS);
    expect(clampAnimationFps(0)).toBe(1);
    expect(clampAnimationFps(100)).toBe(30);
    expect(fpsToGifDelayCentiseconds(10)).toBe(10);
    expect(fpsToGifDelayCentiseconds(1)).toBe(100);
    expect(fpsToGifDelayCentiseconds(30)).toBe(3);
  });

  it('normalizes mixed-size frames by centering them with optional trimming and padding', () => {
    let f1 = createPixelBuffer(8, 8);
    f1 = setPixel(f1, 0, 0, '#ff0000');
    let f2 = createPixelBuffer(10, 8);
    f2 = setPixel(f2, 5, 4, '#00ff00');

    const normalized = normalizeAnimationFrames([f1, f2], false, 1);
    expect(normalized.width).toBe(12);
    expect(normalized.height).toBe(10);
    // f1 (8x8) inside 10x8 centered at +1 X, plus 1px padding => (2, 1)
    expect(getPixel(normalized.frames[0]!, 2, 1)).toBe('#ff0000');

    const trimmed = normalizeAnimationFrames([f1, f2], true, 1);
    expect(trimmed.width).toBe(3); // 1x1 trimmed + 1px padding each side
    expect(trimmed.height).toBe(3);
    expect(getPixel(trimmed.frames[0]!, 1, 1)).toBe('#ff0000');
    expect(getPixel(trimmed.frames[1]!, 1, 1)).toBe('#00ff00');
  });

  it('encodes a spec-compliant multi-frame GIF89a with transparency, loop extension, and lossless LZW round-trip', () => {
    let frame1 = createPixelBuffer(8, 8);
    frame1 = setPixel(frame1, 0, 0, '#ff0000');
    frame1 = setPixel(frame1, 1, 0, '#00ff00');

    let frame2 = createPixelBuffer(8, 8);
    frame2 = setPixel(frame2, 7, 7, '#0000ff');

    const bytes = encodeFramesToGifBytes([frame1, frame2], {
      scale: 2,
      fps: 10,
      backgroundColor: null,
      loopCount: 0,
    });

    // Header: GIF89a
    const header = String.fromCharCode(...bytes.slice(0, 6));
    expect(header).toBe('GIF89a');
    // Trailer: 0x3B
    expect(bytes[bytes.length - 1]).toBe(0x3b);

    // Logical Screen Descriptor: 16x16 (8x8 * 2x scale)
    const width = bytes[6]! | (bytes[7]! << 8);
    const height = bytes[8]! | (bytes[9]! << 8);
    expect(width).toBe(16);
    expect(height).toBe(16);

    // GCT size
    const gctBits = (bytes[10]! & 0x07) + 1;
    const gctBytes = (1 << gctBits) * 3;
    let cursor = 13 + gctBytes;

    // NETSCAPE2.0 extension
    expect(bytes[cursor]).toBe(0x21);
    expect(bytes[cursor + 1]).toBe(0xff);
    const appId = String.fromCharCode(...bytes.slice(cursor + 3, cursor + 14));
    expect(appId).toBe('NETSCAPE2.0');
    cursor += 19;

    // Frame 1 GCE: disposal=2, transparency=1 => 0x09; delay = 10cs
    expect(bytes[cursor]).toBe(0x21);
    expect(bytes[cursor + 1]).toBe(0xf9);
    expect(bytes[cursor + 3]).toBe(0x09);
    expect(bytes[cursor + 4]! | (bytes[cursor + 5]! << 8)).toBe(10);
    cursor += 8;

    // Frame 1 Image Descriptor + LZW round-trip
    expect(bytes[cursor]).toBe(0x2c);
    cursor += 10;
    const decoded1 = decodeLzwSubBlocks(bytes, cursor, 16 * 16);
    expect(decoded1.indices).toHaveLength(256);
    // Top-left 2x2 scaled block is opaque (non-zero index); bottom-right is transparent (0).
    expect(decoded1.indices[0]).toBeGreaterThan(0);
    expect(decoded1.indices[1]).toBe(decoded1.indices[0]);
    expect(decoded1.indices[16]).toBe(decoded1.indices[0]);
    expect(decoded1.indices[255]).toBe(0);

    // Frame 2 GCE + Image Descriptor + LZW round-trip
    cursor = decoded1.nextOffset;
    expect(bytes[cursor]).toBe(0x21);
    expect(bytes[cursor + 1]).toBe(0xf9);
    cursor += 8;
    expect(bytes[cursor]).toBe(0x2c);
    cursor += 10;
    const decoded2 = decodeLzwSubBlocks(bytes, cursor, 16 * 16);
    expect(decoded2.indices).toHaveLength(256);
    expect(decoded2.indices[0]).toBe(0);
    expect(decoded2.indices[255]).toBeGreaterThan(0);
    expect(bytes[decoded2.nextOffset]).toBe(0x3b);
  });

  it('quantizes frames exceeding 255 colors and produces a valid base64 Data URL', () => {
    const bigFrame = createPixelBuffer(20, 20);
    for (let i = 0; i < 400; i += 1) {
      const r = (i * 7) % 256;
      const g = (i * 13) % 256;
      const b = (i * 29) % 256;
      bigFrame.pixels[i] =
        `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    }

    const dataUrl = exportFramesToGifDataUrl([bigFrame], {
      scale: 1,
      fps: 8,
      backgroundColor: '#ffffff',
    });
    expect(dataUrl.startsWith('data:image/gif;base64,')).toBe(true);
  });

  it('supports Forward, Reverse, and Ping-Pong sequences with per-frame custom delays', () => {
    expect(buildPlaybackSequenceIndices(4, 'forward')).toEqual([0, 1, 2, 3]);
    expect(buildPlaybackSequenceIndices(4, 'reverse')).toEqual([3, 2, 1, 0]);
    expect(buildPlaybackSequenceIndices(4, 'ping-pong')).toEqual([0, 1, 2, 3, 2, 1]);
    expect(buildPlaybackSequenceIndices(2, 'ping-pong')).toEqual([0, 1]);

    expect(getEffectiveFrameDurationMs(undefined, 10)).toBe(100);
    expect(getEffectiveFrameDurationMs(350, 10)).toBe(350);

    const f1 = setPixel(createPixelBuffer(8, 8), 0, 0, '#ff0000');
    const f2 = setPixel(createPixelBuffer(8, 8), 1, 0, '#00ff00');
    const f3 = setPixel(createPixelBuffer(8, 8), 2, 0, '#0000ff');

    // Ping-pong 3 frames -> sequence [0, 1, 2, 1] with per-frame delays [100ms, 250ms, 400ms]
    const bytes = encodeFramesToGifBytes([f1, f2, f3], {
      scale: 1,
      fps: 10,
      direction: 'ping-pong',
      frameDurationsMs: [undefined, 250, 400],
      backgroundColor: null,
    });
    const decoded = decodeGifBytes(bytes);
    expect(decoded.frames).toHaveLength(4);
    expect(decoded.frames.map((frame) => frame.delayMs)).toEqual([100, 250, 400, 250]);
  });
});
