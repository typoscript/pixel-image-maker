/**
 * Pure TypeScript weighted median-cut color quantization module.
 * Reduces large RGB sets into compact pixel-art palettes (`8`, `16`, `32`, etc.).
 */

import type { HexColor } from '../types';
import { rgbToHex } from './colorUtils';

/**
 * Discrete 8-bit RGB color triple (`0..255` per channel).
 */
export interface RgbTriple {
  r: number;
  g: number;
  b: number;
}

/**
 * Frequency-weighted RGB histogram entry used by median-cut quantization.
 */
export interface WeightedColorEntry extends RgbTriple {
  count: number;
}

function getBucketChannelRanges(bucket: readonly WeightedColorEntry[]): {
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
    return { maxRange: rangeR, widestChannel: 'r' };
  }
  if (rangeG >= rangeR && rangeG >= rangeB) {
    return { maxRange: rangeG, widestChannel: 'g' };
  }
  return { maxRange: rangeB, widestChannel: 'b' };
}

/**
 * Generates a reduced RGB palette of at most `maxColors` using weighted median-cut quantization.
 */
export function buildMedianCutPalette(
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

/**
 * Finds the nearest RGB color in `palette` using squared Euclidean RGB distance.
 */
export function findNearestPaletteColor(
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
 * Quantizes a packed RGB color histogram (`(r << 16) | (g << 8) | b` keys)
 * down to at most `maxColors` and returns a lookup map to quantized `HexColor` values.
 */
export function buildQuantizedHexLookup(
  histogram: ReadonlyMap<number, WeightedColorEntry>,
  maxColors: number,
): Map<number, HexColor> {
  const palette = buildMedianCutPalette(Array.from(histogram.values()), maxColors);
  const lookup = new Map<number, HexColor>();

  for (const [key, entry] of histogram.entries()) {
    const nearest = findNearestPaletteColor(entry.r, entry.g, entry.b, palette);
    lookup.set(key, rgbToHex(nearest.r, nearest.g, nearest.b));
  }

  return lookup;
}
