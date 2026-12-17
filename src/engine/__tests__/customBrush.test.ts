import { describe, expect, it } from 'vitest';
import type { CanvasToolOptions } from '../../types';
import { buildHoverFootprintOverlay } from '../canvasHoverOverlay';
import {
  createCustomBrushFromSelection,
  drawCustomBrushStroke,
} from '../customBrush';
import {
  countOpaquePixels,
  createPixelBuffer,
  getPixel,
  setPixel,
} from '../pixelBuffer';
import { createSelectionFromBounds, liftSelectionPixels } from '../selection';

describe('customBrush', () => {
  it('captures opaque pixels from a static or lifted selection centered around (0,0)', () => {
    let buffer = createPixelBuffer(10, 10);
    buffer = setPixel(buffer, 2, 2, '#ff0000');
    buffer = setPixel(buffer, 4, 2, '#00ff00');
    buffer = setPixel(buffer, 3, 3, '#0000ff');

    const emptySel = createSelectionFromBounds('rectangle', { x: 7, y: 7 }, { x: 9, y: 9 }, buffer)!;
    expect(createCustomBrushFromSelection(buffer, emptySel)).toBeNull();

    const sel = createSelectionFromBounds('rectangle', { x: 1, y: 1 }, { x: 5, y: 5 }, buffer)!;
    const brush = createCustomBrushFromSelection(buffer, sel)!;
    expect(brush.width).toBe(3);
    expect(brush.height).toBe(2);
    expect(brush.points).toHaveLength(3);
    expect(brush.pixels).toEqual(['#ff0000', '#00ff00', '#0000ff']);

    // Also works on a lifted floating selection
    const lifted = liftSelectionPixels(buffer, sel, false);
    const liftedBrush = createCustomBrushFromSelection(buffer, lifted)!;
    expect(liftedBrush.pixels).toEqual(brush.pixels);
    expect(liftedBrush.points).toEqual(brush.points);
  });

  it('stamps multi-color custom brush with mirror symmetry and alpha lock', () => {
    let src = createPixelBuffer(8, 8);
    src = setPixel(src, 1, 1, '#ff0000');
    src = setPixel(src, 2, 1, '#00ff00');
    const sel = createSelectionFromBounds('rectangle', { x: 1, y: 1 }, { x: 2, y: 1 }, src)!;
    const brush = createCustomBrushFromSelection(src, sel)!;

    // Stamp onto blank 10x10 with horizontal mirror symmetry
    const canvas = createPixelBuffer(10, 10);
    const stamped = drawCustomBrushStroke(
      canvas,
      { x: 2, y: 4 },
      { x: 2, y: 4 },
      brush,
      'horizontal',
    );
    expect(stamped.changed).toBe(true);
    expect(getPixel(stamped.buffer, 2, 4)).toBe('#ff0000');
    expect(getPixel(stamped.buffer, 3, 4)).toBe('#00ff00');
    // Mirrored on right half (width 10 -> 2 mirrors to 7, 3 mirrors to 6)
    expect(getPixel(stamped.buffer, 7, 4)).toBe('#ff0000');
    expect(getPixel(stamped.buffer, 6, 4)).toBe('#00ff00');
    expect(countOpaquePixels(stamped.buffer)).toBe(4);

    // Alpha lock protects transparent cells
    let alphaTarget = createPixelBuffer(8, 8);
    alphaTarget = setPixel(alphaTarget, 3, 3, '#111111');
    const locked = drawCustomBrushStroke(
      alphaTarget,
      { x: 3, y: 3 },
      { x: 3, y: 3 },
      brush,
      'none',
      true,
    );
    expect(getPixel(locked.buffer, 3, 3)).toBe('#ff0000');
    expect(getPixel(locked.buffer, 4, 3)).toBeNull();
  });

  it('builds a multi-color hover ghost preview including mirrored symmetry cells', () => {
    let src = createPixelBuffer(8, 8);
    src = setPixel(src, 0, 0, '#ff0000');
    src = setPixel(src, 1, 0, '#00ff00');
    const sel = createSelectionFromBounds('rectangle', { x: 0, y: 0 }, { x: 1, y: 0 }, src)!;
    const brush = createCustomBrushFromSelection(src, sel)!;

    const toolOptions: CanvasToolOptions = {
      activeTool: 'pencil',
      brushSize: 1,
      brushShape: 'square',
      customBrush: brush,
      pixelPerfect: false,
      ditherMode: false,
      shadeMode: 'darken',
      shadeHueShift: true,
      shapeFillMode: 'outline',
      selectionShape: 'rectangle',
      symmetryMode: 'horizontal',
      activeColor: '#ffffff',
      showGrid: true,
      majorGridInterval: 0,
    };

    const overlay = buildHoverFootprintOverlay(
      { x: 1, y: 2 },
      createPixelBuffer(8, 8),
      false,
      toolOptions,
    );
    expect(overlay).not.toBeNull();
    expect(overlay?.primaryFillColors).toEqual(['#ff0000', '#00ff00']);
    expect(overlay?.mirrorFillColors).toEqual(['#ff0000', '#00ff00']);
    expect(overlay?.mirrorOutlinePoints).toHaveLength(2);
  });
});
