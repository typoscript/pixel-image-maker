import { describe, expect, it } from 'vitest';
import {
  constrainShapeEndPoint,
  constrainSquareEndPoint,
  getBresenhamLinePoints,
  getEllipsePixels,
  getRectanglePixels,
  getShapePixels,
  isShapeTool,
} from '../shapeTools';

describe('shapeTools', () => {
  it('identifies shape tools and constrains Shift aspect ratios and line angles', () => {
    expect(isShapeTool('line')).toBe(true);
    expect(isShapeTool('rectangle')).toBe(true);
    expect(isShapeTool('ellipse')).toBe(true);
    expect(isShapeTool('pencil')).toBe(false);
    expect(isShapeTool('select')).toBe(false);

    // 1:1 square constraint preserves drag direction.
    expect(constrainSquareEndPoint({ x: 5, y: 5 }, { x: 10, y: 7 })).toEqual({
      x: 10,
      y: 10,
    });
    expect(constrainSquareEndPoint({ x: 5, y: 5 }, { x: 2, y: 1 })).toEqual({
      x: 1,
      y: 1,
    });

    // Shift-constrained line snaps to horizontal, vertical, or 45-degree diagonal.
    expect(constrainShapeEndPoint({ x: 2, y: 2 }, { x: 10, y: 3 }, 'line')).toEqual({
      x: 10,
      y: 2,
    });
    expect(constrainShapeEndPoint({ x: 2, y: 2 }, { x: 3, y: 10 }, 'line')).toEqual({
      x: 2,
      y: 10,
    });
    expect(constrainShapeEndPoint({ x: 2, y: 2 }, { x: 8, y: 6 }, 'line')).toEqual({
      x: 8,
      y: 8,
    });
  });

  it('rasterizes gap-free Bresenham lines and outline/filled rectangles', () => {
    const diag = getBresenhamLinePoints({ x: 0, y: 0 }, { x: 4, y: 4 });
    expect(diag).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 3 },
      { x: 4, y: 4 },
    ]);

    const outlineRect = getRectanglePixels({ x: 1, y: 1 }, { x: 4, y: 4 }, 'outline');
    expect(outlineRect).toHaveLength(12); // 4x4 perimeter = 16 - 4 interior
    expect(outlineRect).not.toContainEqual({ x: 2, y: 2 });

    const filledRect = getRectanglePixels({ x: 4, y: 4 }, { x: 1, y: 1 }, 'filled');
    expect(filledRect).toHaveLength(16);
    expect(filledRect).toContainEqual({ x: 2, y: 2 });
  });

  it('rasterizes symmetric outline and filled ellipses including degenerate 1px lines', () => {
    const flat = getEllipsePixels({ x: 1, y: 2 }, { x: 4, y: 2 }, 'outline');
    expect(flat).toHaveLength(4);

    const outline = getEllipsePixels({ x: 0, y: 0 }, { x: 6, y: 6 }, 'outline');
    const filled = getEllipsePixels({ x: 0, y: 0 }, { x: 6, y: 6 }, 'filled');
    expect(filled.length).toBeGreaterThan(outline.length);
    // Center point is present in filled ellipse and absent in outline.
    expect(filled).toContainEqual({ x: 3, y: 3 });
    expect(outline).not.toContainEqual({ x: 3, y: 3 });

    // Every outline point has its horizontal and vertical mirror counterpart inside 0..6.
    const outlineKeys = new Set(outline.map((p) => `${p.x},${p.y}`));
    for (const pt of outline) {
      expect(outlineKeys.has(`${6 - pt.x},${pt.y}`)).toBe(true);
      expect(outlineKeys.has(`${pt.x},${6 - pt.y}`)).toBe(true);
    }

    // getShapePixels applies aspect constraint when requested.
    const squareFromRect = getShapePixels(
      'rectangle',
      { x: 0, y: 0 },
      { x: 4, y: 1 },
      'filled',
      true,
    );
    expect(squareFromRect).toHaveLength(25); // 5x5
  });
});
