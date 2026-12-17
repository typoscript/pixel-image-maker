import { describe, expect, it } from 'vitest';
import { MAX_IMPORT_FRAMES } from '../gifImporter';
import {
  computeSpriteSheetSlices,
  suggestSpriteSheetGrid,
} from '../spriteSheetImporter';

describe('spriteSheetImporter', () => {
  it('heuristically detects horizontal strips, vertical strips, and square grids', () => {
    expect(suggestSpriteSheetGrid(128, 32)).toEqual({ columns: 4, rows: 1 });
    expect(suggestSpriteSheetGrid(32, 96)).toEqual({ columns: 1, rows: 3 });
    expect(suggestSpriteSheetGrid(64, 64)).toEqual({ columns: 2, rows: 2 });
  });

  it('computes exact row-major slice rectangles with spacing and outer margin', () => {
    // 2x2 grid of 16x16 sprites with 2px margin and 4px spacing -> (2*2 + 16*2 + 4) = 40x40 sheet
    const layout = computeSpriteSheetSlices(40, 40, {
      columns: 2,
      rows: 2,
      spacing: 4,
      margin: 2,
    });

    expect(layout.cellWidth).toBe(16);
    expect(layout.cellHeight).toBe(16);
    expect(layout.totalCells).toBe(4);
    expect(layout.truncated).toBe(false);
    expect(layout.slices).toEqual([
      { sx: 2, sy: 2, sw: 16, sh: 16, col: 0, row: 0, index: 0 },
      { sx: 22, sy: 2, sw: 16, sh: 16, col: 1, row: 0, index: 1 },
      { sx: 2, sy: 22, sw: 16, sh: 16, col: 0, row: 1, index: 2 },
      { sx: 22, sy: 22, sw: 16, sh: 16, col: 1, row: 1, index: 3 },
    ]);
  });

  it('safely caps excessive grids at MAX_IMPORT_FRAMES and rejects impossible margins', () => {
    const huge = computeSpriteSheetSlices(1000, 1000, {
      columns: 10,
      rows: 10,
      spacing: 0,
      margin: 0,
    });
    expect(huge.totalCells).toBe(100);
    expect(huge.slices).toHaveLength(MAX_IMPORT_FRAMES);
    expect(huge.truncated).toBe(true);

    const invalid = computeSpriteSheetSlices(16, 16, {
      columns: 4,
      rows: 4,
      spacing: 10,
      margin: 4,
    });
    expect(invalid.slices).toHaveLength(0);
    expect(invalid.cellWidth).toBe(0);
  });
});
