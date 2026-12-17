import { describe, expect, it } from 'vitest';
import { encodeFramesToGifBytes } from '../gifExporter';
import {
  convertDecodedGifFrameToPixelBuffer,
  decodeGifBytes,
  isGifBytes,
} from '../gifImporter';
import {
  arePixelBuffersEqual,
  createPixelBuffer,
  getPixel,
  setPixel,
} from '../pixelBuffer';

describe('gifImporter', () => {
  it('detects valid GIF87a and GIF89a magic headers', () => {
    expect(isGifBytes(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))).toBe(true);
    expect(isGifBytes(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x37, 0x61]))).toBe(true);
    expect(isGifBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]))).toBe(false);
    expect(isGifBytes(new Uint8Array([1, 2, 3]))).toBe(false);
  });

  it('losslessly round-trips multi-frame transparent Animated GIFs with FPS detection', () => {
    let frame1 = createPixelBuffer(8, 8);
    frame1 = setPixel(frame1, 1, 1, '#ff0000');
    frame1 = setPixel(frame1, 2, 1, '#00ff00');

    let frame2 = createPixelBuffer(8, 8);
    frame2 = setPixel(frame2, 5, 4, '#0000ff');
    frame2 = setPixel(frame2, 6, 4, '#ffff00');

    let frame3 = createPixelBuffer(8, 8);
    frame3 = setPixel(frame3, 3, 6, '#ff00ff');

    const encoded = encodeFramesToGifBytes([frame1, frame2, frame3], {
      scale: 1,
      fps: 10,
      backgroundColor: null,
      loopCount: 0,
    });

    const decoded = decodeGifBytes(encoded);
    expect(decoded.width).toBe(8);
    expect(decoded.height).toBe(8);
    expect(decoded.frames).toHaveLength(3);
    expect(decoded.estimatedFps).toBe(10);
    expect(decoded.truncated).toBe(false);

    const importOpts = {
      width: 8,
      height: 8,
      fitMode: 'contain' as const,
      samplingMode: 'nearest' as const,
      alphaThreshold: 128,
      maxColors: 0 as const,
    };

    const imported1 = convertDecodedGifFrameToPixelBuffer(decoded.frames[0]!, importOpts);
    const imported2 = convertDecodedGifFrameToPixelBuffer(decoded.frames[1]!, importOpts);
    const imported3 = convertDecodedGifFrameToPixelBuffer(decoded.frames[2]!, importOpts);

    expect(arePixelBuffersEqual(imported1, frame1)).toBe(true);
    expect(arePixelBuffersEqual(imported2, frame2)).toBe(true);
    expect(arePixelBuffersEqual(imported3, frame3)).toBe(true);
    // Transparent disposal ensures frame 1 pixels do not bleed into frame 2
    expect(getPixel(imported2, 1, 1)).toBeNull();
  });

  it('downsamples scaled GIF frames cleanly and respects maxFrames truncation', () => {
    const f1 = setPixel(createPixelBuffer(8, 8), 0, 0, '#ff0000');
    const f2 = setPixel(createPixelBuffer(8, 8), 7, 7, '#00ff00');
    const f3 = setPixel(createPixelBuffer(8, 8), 3, 3, '#0000ff');

    const encoded = encodeFramesToGifBytes([f1, f2, f3], {
      scale: 2,
      fps: 5,
      backgroundColor: null,
    });

    const capped = decodeGifBytes(encoded, 2);
    expect(capped.width).toBe(16);
    expect(capped.height).toBe(16);
    expect(capped.frames).toHaveLength(2);
    expect(capped.truncated).toBe(true);
    expect(capped.estimatedFps).toBe(5);

    const downsampled = convertDecodedGifFrameToPixelBuffer(capped.frames[0]!, {
      width: 8,
      height: 8,
      fitMode: 'contain',
      samplingMode: 'nearest',
      alphaThreshold: 128,
      maxColors: 0,
    });
    expect(getPixel(downsampled, 0, 0)).toBe('#ff0000');
    expect(getPixel(downsampled, 7, 7)).toBeNull();
  });
});
