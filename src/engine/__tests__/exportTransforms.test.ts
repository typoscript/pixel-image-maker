import { describe, expect, it } from 'vitest';
import {
  formatSpriteSheetMetadataJson,
  getOpaqueBounds,
  packSpriteSheet,
  trimAndPadPixelBuffer,
} from '../exportTransforms';
import { createPixelBuffer, getPixel, setPixel } from '../pixelBuffer';

describe('exportTransforms', () => {
  it('computes tight opaque bounds and returns null for transparent buffers', () => {
    const empty = createPixelBuffer(8, 8);
    expect(getOpaqueBounds(empty)).toBeNull();

    const painted = setPixel(setPixel(empty, 2, 3, '#ff0000'), 5, 6, '#00ff00');
    expect(getOpaqueBounds(painted)).toEqual({
      minX: 2,
      minY: 3,
      maxX: 5,
      maxY: 6,
      width: 4,
      height: 4,
    });
  });

  it('trims transparent borders and applies uniform padding cleanly', () => {
    const base = setPixel(setPixel(createPixelBuffer(8, 8), 2, 1, '#ff0000'), 4, 3, '#0000ff');

    // No-op returns the original reference.
    expect(
      trimAndPadPixelBuffer(base, { trimTransparent: false, padding: 0 }),
    ).toBe(base);

    // Trim only: 3x3 tight crop.
    const trimmed = trimAndPadPixelBuffer(base, { trimTransparent: true, padding: 0 });
    expect(trimmed.width).toBe(3);
    expect(trimmed.height).toBe(3);
    expect(getPixel(trimmed, 0, 0)).toBe('#ff0000');
    expect(getPixel(trimmed, 2, 2)).toBe('#0000ff');

    // Trim + 2px padding: 7x7 with original pixels shifted by +2.
    const padded = trimAndPadPixelBuffer(base, { trimTransparent: true, padding: 2 });
    expect(padded.width).toBe(7);
    expect(padded.height).toBe(7);
    expect(getPixel(padded, 0, 0)).toBeNull();
    expect(getPixel(padded, 2, 2)).toBe('#ff0000');
    expect(getPixel(padded, 4, 4)).toBe('#0000ff');

    // Empty buffer with trim preserves original dimensions instead of returning 0x0.
    const empty = createPixelBuffer(8, 8);
    const trimmedEmpty = trimAndPadPixelBuffer(empty, {
      trimTransparent: true,
      padding: 1,
    });
    expect(trimmedEmpty.width).toBe(10);
    expect(trimmedEmpty.height).toBe(10);
  });

  it('packs multiple frames into strip and grid sprite sheets with spacing, padding, and trim', () => {
    const frameA = setPixel(createPixelBuffer(8, 8), 3, 3, '#ff0000');
    const frameB = setPixel(
      setPixel(createPixelBuffer(8, 8), 1, 1, '#00ff00'),
      3,
      2,
      '#00ff00',
    );
    const frameC = setPixel(createPixelBuffer(8, 8), 0, 0, '#0000ff');

    // Horizontal strip with per-frame trim:
    // frameA trimmed = 1x1, frameB trimmed = 3x2, frameC trimmed = 1x1 => cell = 3x2.
    const strip = packSpriteSheet(
      [
        { name: 'Idle', buffer: frameA },
        { name: 'Walk', buffer: frameB },
        { name: 'Jump', buffer: frameC },
      ],
      {
        layout: 'strip',
        spacing: 2,
        padding: 1,
        trimEachFrame: true,
      },
    );

    expect(strip.columns).toBe(3);
    expect(strip.rows).toBe(1);
    expect(strip.cellWidth).toBe(3);
    expect(strip.cellHeight).toBe(2);
    // width = 1*2 + 3*3 + 2*2 = 15, height = 1*2 + 1*2 = 4
    expect(strip.buffer.width).toBe(15);
    expect(strip.buffer.height).toBe(4);

    // Frame A (1x1) centered in 3x2 cell at (1, 1) -> placed at (2, 1).
    expect(getPixel(strip.buffer, 2, 1)).toBe('#ff0000');
    // Frame B (3x2) at cell (6, 1) -> top-left at (6, 1) and bottom-right at (8, 2).
    expect(getPixel(strip.buffer, 6, 1)).toBe('#00ff00');
    expect(getPixel(strip.buffer, 8, 2)).toBe('#00ff00');

    // Grid layout with 2 columns: 2x2 grid for 3 frames.
    const grid = packSpriteSheet(
      [
        { name: 'Idle', buffer: frameA },
        { name: 'Walk', buffer: frameB },
        { name: 'Jump', buffer: frameC },
      ],
      {
        layout: 'grid',
        columns: 2,
        spacing: 1,
        padding: 0,
        trimEachFrame: false,
      },
    );

    expect(grid.columns).toBe(2);
    expect(grid.rows).toBe(2);
    expect(grid.buffer.width).toBe(8 * 2 + 1);
    expect(grid.buffer.height).toBe(8 * 2 + 1);
    // Frame C placed in row 1, col 0 => y = 9, x = 0.
    expect(getPixel(grid.buffer, 0, 9)).toBe('#0000ff');
  });

  it('formats scaled sprite sheet JSON metadata accurately', () => {
    const frameA = setPixel(createPixelBuffer(8, 8), 0, 0, '#ffffff');
    const frameB = setPixel(createPixelBuffer(8, 8), 0, 0, '#000000');
    const sheet = packSpriteSheet(
      [
        { name: 'Frame 1', buffer: frameA },
        { name: 'Frame 2', buffer: frameB },
      ],
      {
        layout: 'strip',
        spacing: 2,
        padding: 1,
        trimEachFrame: false,
      },
    );

    const parsed = JSON.parse(formatSpriteSheetMetadataJson(sheet, 4)) as {
      meta: { size: { w: number; h: number }; scale: number; columns: number };
      frames: Array<{ name: string; frame: { x: number; y: number; w: number; h: number } }>;
    };

    expect(parsed.meta.scale).toBe(4);
    expect(parsed.meta.columns).toBe(2);
    expect(parsed.meta.size).toEqual({ w: 20 * 4, h: 10 * 4 });
    expect(parsed.frames).toHaveLength(2);
    expect(parsed.frames[0]?.frame).toEqual({ x: 4, y: 4, w: 32, h: 32 });
    expect(parsed.frames[1]?.frame).toEqual({ x: 44, y: 4, w: 32, h: 32 });
  });
});
