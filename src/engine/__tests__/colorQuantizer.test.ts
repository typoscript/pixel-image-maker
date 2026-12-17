import { describe, expect, it } from 'vitest';
import {
  buildMedianCutPalette,
  buildQuantizedHexLookup,
  findNearestPaletteColor,
} from '../colorQuantizer';
import type { WeightedColorEntry } from '../colorQuantizer';

describe('colorQuantizer', () => {
  it('returns empty palette for empty input or non-positive maxColors and preserves small palettes', () => {
    expect(buildMedianCutPalette([], 8)).toEqual([]);
    expect(buildMedianCutPalette([{ r: 255, g: 0, b: 0, count: 1 }], 0)).toEqual([]);

    const entries: WeightedColorEntry[] = [
      { r: 255, g: 0, b: 0, count: 5 },
      { r: 0, g: 255, b: 0, count: 3 },
    ];
    expect(buildMedianCutPalette(entries, 8)).toEqual([
      { r: 255, g: 0, b: 0 },
      { r: 0, g: 255, b: 0 },
    ]);
  });

  it('reduces multi-color inputs to at most maxColors and weights centroids by pixel frequency', () => {
    const entries: WeightedColorEntry[] = [
      { r: 10, g: 10, b: 10, count: 90 },
      { r: 30, g: 30, b: 30, count: 10 },
      { r: 240, g: 20, b: 20, count: 80 },
      { r: 220, g: 40, b: 40, count: 20 },
    ];

    const palette = buildMedianCutPalette(entries, 2);
    expect(palette).toHaveLength(2);

    // Weighted average of dark cluster: (10*90 + 30*10) / 100 = 12
    const nearDark = findNearestPaletteColor(10, 10, 10, palette);
    expect(nearDark).toEqual({ r: 12, g: 12, b: 12 });

    // Weighted average of red cluster: r=(240*80 + 220*20)/100 = 236, g/b=(20*80 + 40*20)/100 = 24
    const nearRed = findNearestPaletteColor(245, 15, 15, palette);
    expect(nearRed).toEqual({ r: 236, g: 24, b: 24 });
  });

  it('builds a quantized hex lookup map limiting distinct output colors to maxColors', () => {
    const histogram = new Map<number, WeightedColorEntry>();
    for (let i = 0; i < 32; i += 1) {
      const r = i * 8;
      const g = (31 - i) * 8;
      const b = (i % 4) * 60;
      const key = (r << 16) | (g << 8) | b;
      histogram.set(key, { r, g, b, count: i + 1 });
    }

    const lookup = buildQuantizedHexLookup(histogram, 4);
    expect(lookup.size).toBe(histogram.size);
    const uniqueHexes = new Set(lookup.values());
    expect(uniqueHexes.size).toBeLessThanOrEqual(4);
  });
});
