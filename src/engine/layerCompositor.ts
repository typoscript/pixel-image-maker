/**
 * Pure TypeScript multi-layer W3C Compositing & Blending engine (sRGB).
 * Supports Porter-Duff `source-over` alpha compositing with separable blend modes
 * (`normal`, `multiply`, `screen`, `overlay`, `add`) bottom-to-top.
 */

import type {
  HexColor,
  Layer,
  LayerBlendMode,
  LayerStack,
  PixelBuffer,
  PixelColor,
} from '../types';
import { parseHexRgb, rgbToHex } from './colorUtils';
import { clonePixelBuffer } from './pixelBuffer';

/**
 * Per-pixel composited result retaining accumulated alpha (`0..1`) so live `<canvas>`
 * rendering over a checkerboard matches exported `PixelBuffer` colors identically.
 */
export interface CompositedLayerSurface {
  width: number;
  height: number;
  pixels: PixelColor[];
  alphas: Float32Array;
}

/**
 * Computes a single sRGB channel (`0..255`) using the W3C separable blend formula.
 */
export function blendChannelValue(
  base: number,
  src: number,
  mode: LayerBlendMode,
): number {
  switch (mode) {
    case 'multiply':
      return (base * src) / 255;
    case 'screen':
      return 255 - ((255 - base) * (255 - src)) / 255;
    case 'overlay':
      return base < 128
        ? (2 * base * src) / 255
        : 255 - (2 * (255 - base) * (255 - src)) / 255;
    case 'add':
      return Math.min(255, base + src);
    case 'normal':
    default:
      return src;
  }
}

/**
 * Composites an ordered slice of layers (bottom-to-top) while preserving per-pixel
 * accumulated alpha (`0..1`) for crisp non-destructive `<canvas>` surface rendering.
 */
export function compositeLayerListWithAlpha(
  layers: readonly Layer[],
  width: number,
  height: number,
): CompositedLayerSurface {
  const visibleLayers = layers.filter((layer) => layer.visible && layer.opacity > 0);
  const pixelCount = width * height;
  const pixels = new Array<PixelColor>(pixelCount).fill(null);
  const alphas = new Float32Array(pixelCount);

  if (visibleLayers.length === 0) {
    return { width, height, pixels, alphas };
  }

  for (let i = 0; i < pixelCount; i += 1) {
    let outHex: HexColor | null = null;
    let outR = 0;
    let outG = 0;
    let outB = 0;
    let outA = 0;

    for (const layer of visibleLayers) {
      const color = layer.buffer.pixels[i];
      if (!color) {
        continue;
      }

      const srcA = layer.opacity;
      const mode: LayerBlendMode = layer.blendMode ?? 'normal';

      // Fast path: opaque Normal layer or first pixel on empty backdrop.
      if (srcA >= 0.999 && (mode === 'normal' || outA <= 0)) {
        outHex = color;
        outA = 1;
        continue;
      }

      if (outA <= 0) {
        const [srcR, srcG, srcB] = parseHexRgb(color);
        outR = srcR;
        outG = srcG;
        outB = srcB;
        outA = srcA;
        continue;
      }

      if (outHex !== null) {
        const [prevR, prevG, prevB] = parseHexRgb(outHex);
        outR = prevR;
        outG = prevG;
        outB = prevB;
        outHex = null;
      }

      const [srcR, srcG, srcB] = parseHexRgb(color);
      const nextA = srcA + outA * (1 - srcA);
      if (nextA <= 0) {
        continue;
      }

      if (mode === 'normal') {
        outR = (srcR * srcA + outR * outA * (1 - srcA)) / nextA;
        outG = (srcG * srcA + outG * outA * (1 - srcA)) / nextA;
        outB = (srcB * srcA + outB * outA * (1 - srcA)) / nextA;
        outA = nextA;
      } else {
        const blendedR = blendChannelValue(outR, srcR, mode);
        const blendedG = blendChannelValue(outG, srcG, mode);
        const blendedB = blendChannelValue(outB, srcB, mode);
        const srcOnlyWeight = (1 - outA) * srcA;
        const dstOnlyWeight = (1 - srcA) * outA;
        const overlapWeight = srcA * outA;

        outR =
          (srcOnlyWeight * srcR + dstOnlyWeight * outR + overlapWeight * blendedR) /
          nextA;
        outG =
          (srcOnlyWeight * srcG + dstOnlyWeight * outG + overlapWeight * blendedG) /
          nextA;
        outB =
          (srcOnlyWeight * srcB + dstOnlyWeight * outB + overlapWeight * blendedB) /
          nextA;
        outA = nextA;
      }
    }

    if (outHex !== null) {
      pixels[i] = outHex;
      alphas[i] = outA;
    } else if (outA > 0) {
      pixels[i] = rgbToHex(outR, outG, outB);
      alphas[i] = outA;
    }
  }

  return { width, height, pixels, alphas };
}

/**
 * Composites an ordered slice of layers (bottom-to-top) into a single flat `PixelBuffer`
 * using W3C separable blend modes and Porter-Duff `source-over` alpha blending.
 */
export function compositeLayerList(
  layers: readonly Layer[],
  width: number,
  height: number,
): PixelBuffer {
  const visibleLayers = layers.filter((layer) => layer.visible && layer.opacity > 0);

  if (visibleLayers.length === 0) {
    return {
      width,
      height,
      pixels: new Array<PixelColor>(width * height).fill(null),
    };
  }

  // Fast path: single fully opaque layer needs zero blending math.
  if (
    visibleLayers.length === 1 &&
    visibleLayers[0] &&
    visibleLayers[0].opacity >= 0.999
  ) {
    return clonePixelBuffer(visibleLayers[0].buffer);
  }

  const composited = compositeLayerListWithAlpha(visibleLayers, width, height);
  return {
    width: composited.width,
    height: composited.height,
    pixels: composited.pixels,
  };
}

/**
 * Composites all visible layers of a `LayerStack` (bottom-to-top) into a single `PixelBuffer`.
 */
export function compositeLayers(stack: LayerStack): PixelBuffer {
  return compositeLayerList(stack.layers, stack.width, stack.height);
}
