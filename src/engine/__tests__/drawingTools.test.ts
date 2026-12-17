import { describe, expect, it } from 'vitest';
import {
  applyDrawingTool,
  clampBrushSize,
  drawPixelPoints,
  drawStrokeSegment,
  filterPixelPerfectPoints,
  floodFill,
  getBresenhamLinePoints,
  getBrushFootprint,
  getEllipsePixels,
  getRectanglePixels,
} from '../drawingTools';
import {
  countOpaquePixels,
  createPixelBuffer,
  getPixel,
  setPixel,
} from '../pixelBuffer';

describe('drawingTools & shapeTools', () => {
  it('interpolates continuous gap-free Bresenham strokes', () => {
    const points = getBresenhamLinePoints({ x: 0, y: 0 }, { x: 7, y: 3 });
    expect(points[0]).toEqual({ x: 0, y: 0 });
    expect(points[points.length - 1]).toEqual({ x: 7, y: 3 });

    for (let i = 1; i < points.length; i += 1) {
      const prev = points[i - 1]!;
      const curr = points[i]!;
      expect(Math.abs(curr.x - prev.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(curr.y - prev.y)).toBeLessThanOrEqual(1);
    }

    const buffer = createPixelBuffer(16, 16);
    const result = drawStrokeSegment(buffer, { x: 1, y: 1 }, { x: 6, y: 1 }, '#ff0000');
    expect(result.changed).toBe(true);
    expect(countOpaquePixels(result.buffer)).toBe(6);
  });

  it('supports mirror symmetry during strokes and flood fill', () => {
    const buffer = createPixelBuffer(8, 8);
    const stroked = drawStrokeSegment(
      buffer,
      { x: 1, y: 2 },
      { x: 1, y: 2 },
      '#00ff00',
      'both',
    );
    expect(getPixel(stroked.buffer, 1, 2)).toBe('#00ff00');
    expect(getPixel(stroked.buffer, 6, 2)).toBe('#00ff00');
    expect(getPixel(stroked.buffer, 1, 5)).toBe('#00ff00');
    expect(getPixel(stroked.buffer, 6, 5)).toBe('#00ff00');
  });

  it('flood-fills a 100x100 canvas iteratively without stack overflow', () => {
    const large = createPixelBuffer(100, 100);
    const filled = floodFill(large, { x: 50, y: 50 }, '#336699');
    expect(filled.changed).toBe(true);
    expect(countOpaquePixels(filled.buffer)).toBe(10000);
    expect(getPixel(filled.buffer, 0, 0)).toBe('#336699');
    expect(getPixel(filled.buffer, 99, 99)).toBe('#336699');

    // Filling with the same color is a no-op
    const noop = floodFill(filled.buffer, { x: 50, y: 50 }, '#336699');
    expect(noop.changed).toBe(false);
    expect(noop.buffer).toBe(filled.buffer);
  });

  it('rasterizes rectangle and ellipse outline/filled modes and samples with eyedropper', () => {
    const rectOutline = getRectanglePixels({ x: 1, y: 1 }, { x: 4, y: 4 }, 'outline');
    const rectFilled = getRectanglePixels({ x: 1, y: 1 }, { x: 4, y: 4 }, 'filled');
    expect(rectOutline.length).toBe(12);
    expect(rectFilled.length).toBe(16);

    const ellipseFilled = getEllipsePixels({ x: 0, y: 0 }, { x: 6, y: 6 }, 'filled');
    expect(ellipseFilled.some((p) => p.x === 3 && p.y === 3)).toBe(true);

    const painted = applyDrawingTool(
      createPixelBuffer(8, 8),
      'pencil',
      { x: 2, y: 2 },
      '#abcdef',
    );
    const sampled = applyDrawingTool(
      painted.buffer,
      'eyedropper',
      { x: 2, y: 2 },
      '#000000',
    );
    expect(sampled.changed).toBe(false);
    expect(sampled.pickedColor).toBe('#abcdef');
  });

  it('expands brush sizes 1-8px cleanly and mirrors strokes symmetrically', () => {
    expect(clampBrushSize(0)).toBe(1);
    expect(clampBrushSize(4)).toBe(4);
    expect(clampBrushSize(20)).toBe(8);

    expect(getBrushFootprint({ x: 4, y: 4 }, 1)).toEqual([{ x: 4, y: 4 }]);
    expect(getBrushFootprint({ x: 4, y: 4 }, 3)).toHaveLength(9);

    // Circle brush footprints carve symmetric pixel-art circles for sizes 3..8
    const circle3 = getBrushFootprint({ x: 4, y: 4 }, 3, 'circle');
    expect(circle3).toHaveLength(5);
    expect(circle3.some((p) => p.x === 3 && p.y === 3)).toBe(false); // corner trimmed
    expect(circle3.some((p) => p.x === 4 && p.y === 3)).toBe(true);
    expect(getBrushFootprint({ x: 4, y: 4 }, 4, 'circle')).toHaveLength(12);
    expect(getBrushFootprint({ x: 4, y: 4 }, 5, 'circle')).toHaveLength(21);
    expect(getBrushFootprint({ x: 4, y: 4 }, 7, 'circle')).toHaveLength(37);
    expect(getBrushFootprint({ x: 4, y: 4 }, 8, 'circle')).toHaveLength(52);

    const circleBuffer = drawStrokeSegment(
      createPixelBuffer(16, 16),
      { x: 6, y: 6 },
      { x: 6, y: 6 },
      '#00ff00',
      'none',
      5,
      false,
      false,
      'bayer2x2',
      'circle',
    );
    expect(countOpaquePixels(circleBuffer.buffer)).toBe(21);

    const buffer = createPixelBuffer(16, 16);
    const painted = drawStrokeSegment(
      buffer,
      { x: 4, y: 4 },
      { x: 4, y: 4 },
      '#ff0000',
      'none',
      3,
    );
    expect(countOpaquePixels(painted.buffer)).toBe(9);
    expect(getPixel(painted.buffer, 3, 3)).toBe('#ff0000');
    expect(getPixel(painted.buffer, 5, 5)).toBe('#ff0000');

    // Even 2x2 brush mirrored horizontally stays perfectly symmetric
    const symBuffer = createPixelBuffer(8, 8);
    const mirrored = drawStrokeSegment(
      symBuffer,
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      '#00ff00',
      'horizontal',
      2,
    );
    expect(getPixel(mirrored.buffer, 0, 0)).toBe('#00ff00');
    expect(getPixel(mirrored.buffer, 1, 0)).toBe('#00ff00');
    expect(getPixel(mirrored.buffer, 6, 0)).toBe('#00ff00');
    expect(getPixel(mirrored.buffer, 7, 0)).toBe('#00ff00');
  });

  it('removes L-shaped corner doubles in Pixel-Perfect mode', () => {
    const staircase = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 3, y: 3 },
    ];
    expect(filterPixelPerfectPoints(staircase)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 3 },
    ]);

    // Straight lines stay untouched
    const straight = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
    ];
    expect(filterPixelPerfectPoints(straight)).toEqual(straight);
  });

  it('protects transparent cells and blocks erasing when alphaLock is enabled', () => {
    let buffer = createPixelBuffer(8, 8);
    buffer = setPixel(buffer, 2, 2, '#111111');
    buffer = setPixel(buffer, 3, 2, '#111111');

    // Painting a 3x3 brush centered at (2, 2) with alphaLock only recolors existing opaque cells
    const recolored = drawStrokeSegment(
      buffer,
      { x: 2, y: 2 },
      { x: 2, y: 2 },
      '#ff0000',
      'none',
      3,
      true,
    );
    expect(recolored.changed).toBe(true);
    expect(getPixel(recolored.buffer, 2, 2)).toBe('#ff0000');
    expect(getPixel(recolored.buffer, 3, 2)).toBe('#ff0000');
    expect(getPixel(recolored.buffer, 1, 2)).toBeNull();
    expect(countOpaquePixels(recolored.buffer)).toBe(2);

    // Erasing with alphaLock is a no-op
    const erased = drawPixelPoints(recolored.buffer, [{ x: 2, y: 2 }], null, 'none', true);
    expect(erased.changed).toBe(false);
    expect(getPixel(erased.buffer, 2, 2)).toBe('#ff0000');

    // Flood fill on transparent cell does nothing when alphaLock is true
    const fillTransparent = floodFill(recolored.buffer, { x: 0, y: 0 }, '#00ff00', 'none', true);
    expect(fillTransparent.changed).toBe(false);

    // Flood fill on opaque cell recolors only the contiguous opaque region
    const fillOpaque = floodFill(recolored.buffer, { x: 2, y: 2 }, '#00ff00', 'none', true);
    expect(fillOpaque.changed).toBe(true);
    expect(getPixel(fillOpaque.buffer, 2, 2)).toBe('#00ff00');
    expect(getPixel(fillOpaque.buffer, 3, 2)).toBe('#00ff00');
    expect(countOpaquePixels(fillOpaque.buffer)).toBe(2);
  });

  it('paints a 2x2 checkerboard pattern when ditherMode is enabled', () => {
    const buffer = createPixelBuffer(8, 8);
    // 4x4 brush centered at (3, 3) covers 16 cells; 2x2 dither paints exactly 8 checkerboard cells
    const dithered = drawStrokeSegment(
      buffer,
      { x: 3, y: 3 },
      { x: 3, y: 3 },
      '#ff004d',
      'none',
      4,
      false,
      true,
    );
    expect(dithered.changed).toBe(true);
    expect(countOpaquePixels(dithered.buffer)).toBe(8);
    expect(getPixel(dithered.buffer, 2, 2)).toBe('#ff004d');
    expect(getPixel(dithered.buffer, 3, 2)).toBeNull();
    expect(getPixel(dithered.buffer, 3, 3)).toBe('#ff004d');
  });

  it('replaces disconnected matching pixels globally when contiguous is false while respecting alphaLock', () => {
    let buffer = createPixelBuffer(8, 8);
    buffer = setPixel(buffer, 1, 1, '#ff0000');
    buffer = setPixel(buffer, 2, 1, '#ff0000');
    buffer = setPixel(buffer, 6, 6, '#ff0000'); // isolated same-color pixel
    buffer = setPixel(buffer, 4, 4, '#0000ff'); // different color

    // Contiguous fill (default) only recolors the connected region at (1, 1)-(2, 1)
    const contiguousFill = floodFill(buffer, { x: 1, y: 1 }, '#00ff00', 'none', false, true);
    expect(contiguousFill.changed).toBe(true);
    expect(getPixel(contiguousFill.buffer, 1, 1)).toBe('#00ff00');
    expect(getPixel(contiguousFill.buffer, 2, 1)).toBe('#00ff00');
    expect(getPixel(contiguousFill.buffer, 6, 6)).toBe('#ff0000');
    expect(getPixel(contiguousFill.buffer, 4, 4)).toBe('#0000ff');

    // Non-contiguous (Global) fill recolors every matching red pixel across the layer
    const globalFill = floodFill(buffer, { x: 1, y: 1 }, '#00ff00', 'none', false, false);
    expect(globalFill.changed).toBe(true);
    expect(getPixel(globalFill.buffer, 1, 1)).toBe('#00ff00');
    expect(getPixel(globalFill.buffer, 2, 1)).toBe('#00ff00');
    expect(getPixel(globalFill.buffer, 6, 6)).toBe('#00ff00');
    expect(getPixel(globalFill.buffer, 4, 4)).toBe('#0000ff');

    // Global fill on transparent cell is blocked when alphaLock is enabled
    const lockedGlobal = floodFill(buffer, { x: 0, y: 0 }, '#00ff00', 'none', true, false);
    expect(lockedGlobal.changed).toBe(false);
  });
});
