/**
 * Pure TypeScript multi-layer Porter-Duff compositing engine.
 * Flattens ordered layer slices bottom-to-top into a single `PixelBuffer`
 * while respecting visibility and per-layer opacity.
 */

import type {
  HexColor,
  Layer,
  LayerStack,
  PixelBuffer,
  PixelColor,
} from '../types';
import { parseHexRgb, rgbToHex } from './colorUtils';
import { clonePixelBuffer } from './pixelBuffer';

/**
 * Composites an ordered slice of layers (bottom-to-top) into a single flat `PixelBuffer`
 * using Porter-Duff `source-over` alpha blending for semi-transparent layers.
 */
export function compositeLayerList(
  layers: readonly Layer[],
  width: number,
  height: number,
): PixelBuffer {
  const visibleLayers = layers.filter((layer) => layer.visible && layer.opacity > 0);
  const pixelCount = width * height;
  const pixels = new Array<PixelColor>(pixelCount).fill(null);

  if (visibleLayers.length === 0) {
    return { width, height, pixels };
  }

  // Fast path: single fully opaque layer needs zero blending math.
  if (
    visibleLayers.length === 1 &&
    visibleLayers[0] &&
    visibleLayers[0].opacity >= 0.999
  ) {
    return clonePixelBuffer(visibleLayers[0].buffer);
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

      if (layer.opacity >= 0.999) {
        outHex = color;
        outA = 1;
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
      const srcA = layer.opacity;

      if (outA <= 0) {
        outR = srcR;
        outG = srcG;
        outB = srcB;
        outA = srcA;
      } else {
        const nextA = srcA + outA * (1 - srcA);
        if (nextA > 0) {
          outR = (srcR * srcA + outR * outA * (1 - srcA)) / nextA;
          outG = (srcG * srcA + outG * outA * (1 - srcA)) / nextA;
          outB = (srcB * srcA + outB * outA * (1 - srcA)) / nextA;
          outA = nextA;
        }
      }
    }

    if (outHex !== null) {
      pixels[i] = outHex;
    } else if (outA > 0) {
      pixels[i] = rgbToHex(outR, outG, outB);
    }
  }

  return { width, height, pixels };
}

/**
 * Composites all visible layers of a `LayerStack` (bottom-to-top) into a single `PixelBuffer`.
 */
export function compositeLayers(stack: LayerStack): PixelBuffer {
  return compositeLayerList(stack.layers, stack.width, stack.height);
}
