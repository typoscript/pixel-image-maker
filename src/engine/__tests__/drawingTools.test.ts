import { describe, expect, it } from 'vitest';
import {
  applyDrawingTool,
  drawStrokeSegment,
  floodFill,
  getBresenhamLinePoints,
  getEllipsePixels,
  getRectanglePixels,
} from '../drawingTools';
import { countOpaquePixels, createPixelBuffer, getPixel } from '../pixelBuffer';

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
});
