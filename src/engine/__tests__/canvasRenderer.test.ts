import { describe, expect, it } from 'vitest';
import type { CanvasToolOptions } from '../../types';
import { blendHexWithTint } from '../canvasOverlays';
import {
  buildHoverFootprintOverlay,
  getCanvasDimensions,
  getEffectivePixelScale,
  getMajorGridLinePositions,
  getNextMajorGridInterval,
  gridPointToCanvasRect,
} from '../canvasRenderer';
import { createPixelBuffer, setPixel } from '../pixelBuffer';

describe('canvasRenderer major grid guides and coordinate helpers', () => {
  it('cycles major grid intervals 0 -> 4 -> 8 -> 16 -> 0', () => {
    expect(getNextMajorGridInterval(0)).toBe(4);
    expect(getNextMajorGridInterval(4)).toBe(8);
    expect(getNextMajorGridInterval(8)).toBe(16);
    expect(getNextMajorGridInterval(16)).toBe(0);
  });

  it('computes interior subdivision positions cleanly for various grid sizes', () => {
    expect(getMajorGridLinePositions(16, 0)).toEqual([]);
    expect(getMajorGridLinePositions(16, 16)).toEqual([]);
    expect(getMajorGridLinePositions(16, 4)).toEqual([4, 8, 12]);
    expect(getMajorGridLinePositions(16, 8)).toEqual([8]);
    expect(getMajorGridLinePositions(32, 8)).toEqual([8, 16, 24]);
    expect(getMajorGridLinePositions(64, 16)).toEqual([16, 32, 48]);
    expect(getMajorGridLinePositions(100, 16)).toEqual([16, 32, 48, 64, 80, 96]);
  });

  it('computes crisp integer pixel scales, canvas dimensions, and cell rects', () => {
    expect(getEffectivePixelScale({ pixelScale: 10, zoom: 1.5 })).toBe(15);
    expect(getEffectivePixelScale({ pixelScale: 0, zoom: 0.25 })).toBe(1);
    expect(
      getCanvasDimensions({ width: 16, height: 12 }, { pixelScale: 8, zoom: 2 }),
    ).toEqual({ width: 256, height: 192 });
    expect(
      gridPointToCanvasRect({ x: 3, y: 4 }, { pixelScale: 10, zoom: 1 }),
    ).toEqual({ x: 30, y: 40, width: 10, height: 10 });
  });

  it('blends pixel colors cleanly toward onion-skin red/blue tints', () => {
    expect(blendHexWithTint('#000000', [255, 0, 0], 0)).toBe('#000000');
    expect(blendHexWithTint('#000000', [255, 0, 0], 1)).toBe('#ff0000');
    expect(blendHexWithTint('#000000', [200, 100, 50], 0.5)).toBe('#643219');
  });

  it('builds hover brush footprints with symmetry ghosts, 2x2 dither, and alpha-lock filtering', () => {
    let buffer = createPixelBuffer(16, 16);
    buffer = setPixel(buffer, 2, 2, '#112233');
    buffer = setPixel(buffer, 13, 2, '#445566');

    const baseToolOptions: CanvasToolOptions = {
      activeTool: 'pencil',
      brushSize: 3,
      pixelPerfect: false,
      ditherMode: false,
      shadeMode: 'darken',
      shadeHueShift: true,
      shapeFillMode: 'outline',
      selectionShape: 'rectangle',
      symmetryMode: 'horizontal',
      activeColor: '#ff0055',
      showGrid: true,
      majorGridInterval: 0,
    };

    // 3x3 pencil with horizontal symmetry -> 9 primary cells + 9 mirrored cells.
    const penHover = buildHoverFootprintOverlay(
      { x: 2, y: 2 },
      buffer,
      false,
      baseToolOptions,
    );
    expect(penHover).not.toBeNull();
    expect(penHover?.mode).toBe('paint');
    expect(penHover?.fillColor).toBe('#ff0055');
    expect(penHover?.primaryOutlinePoints).toHaveLength(9);
    expect(penHover?.primaryFillPoints).toHaveLength(9);
    expect(penHover?.mirrorOutlinePoints).toHaveLength(9);
    expect(penHover?.mirrorFillPoints).toHaveLength(9);

    // 2x2 Dither keeps full outline but filters fill points to checkerboard lattice cells.
    const ditherHover = buildHoverFootprintOverlay({ x: 2, y: 2 }, buffer, false, {
      ...baseToolOptions,
      ditherMode: true,
    });
    expect(ditherHover?.primaryOutlinePoints).toHaveLength(9);
    expect(ditherHover?.primaryFillPoints).toHaveLength(5);

    // Alpha Lock restricts paint fill points to existing opaque pixels only.
    const lockedHover = buildHoverFootprintOverlay(
      { x: 2, y: 2 },
      buffer,
      true,
      baseToolOptions,
    );
    expect(lockedHover?.primaryFillPoints).toEqual([{ x: 2, y: 2 }]);
    expect(lockedHover?.mirrorFillPoints).toEqual([{ x: 13, y: 2 }]);

    // Shade tool filters fill points to opaque pixels even without Alpha Lock.
    const shadeHover = buildHoverFootprintOverlay({ x: 2, y: 2 }, buffer, false, {
      ...baseToolOptions,
      activeTool: 'shade',
      shadeMode: 'lighten',
    });
    expect(shadeHover?.mode).toBe('shade-lighten');
    expect(shadeHover?.primaryFillPoints).toEqual([{ x: 2, y: 2 }]);
    expect(shadeHover?.mirrorFillPoints).toEqual([{ x: 13, y: 2 }]);

    // Non-drawing tools return null so standard cursor handling applies.
    expect(
      buildHoverFootprintOverlay({ x: 2, y: 2 }, buffer, false, {
        ...baseToolOptions,
        activeTool: 'eyedropper',
      }),
    ).toBeNull();
  });
});
