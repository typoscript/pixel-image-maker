import { describe, expect, it } from 'vitest';
import { countOpaquePixels, createPixelBuffer, getPixel, setPixel } from '../pixelBuffer';
import {
  commitSelectionToBuffer,
  createSelectionFromBounds,
  createWandSelection,
  deleteSelectionFromBuffer,
  getSelectionBounds,
  liftSelectionPixels,
  translateSelection,
} from '../selection';

describe('selection', () => {
  it('lifts, moves, commits, and duplicates marquee selections', () => {
    let buffer = createPixelBuffer(8, 8);
    buffer = setPixel(buffer, 1, 1, '#ff0000');
    buffer = setPixel(buffer, 2, 1, '#00ff00');

    const marquee = createSelectionFromBounds(
      'rectangle',
      { x: 1, y: 1 },
      { x: 2, y: 2 },
      buffer,
    );
    expect(marquee).not.toBeNull();

    // Move (cut original)
    const lifted = liftSelectionPixels(buffer, marquee!, false);
    const moved = translateSelection(lifted, 3, 2);
    const committed = commitSelectionToBuffer(buffer, moved);
    expect(committed.changed).toBe(true);
    expect(getPixel(committed.buffer, 1, 1)).toBeNull();
    expect(getPixel(committed.buffer, 4, 3)).toBe('#ff0000');
    expect(getPixel(committed.buffer, 5, 3)).toBe('#00ff00');

    // Alt-drag duplicate leaves originals intact
    const duplicated = liftSelectionPixels(buffer, marquee!, true);
    const dupMoved = translateSelection(duplicated, 0, 3);
    const dupCommitted = commitSelectionToBuffer(buffer, dupMoved);
    expect(getPixel(dupCommitted.buffer, 1, 1)).toBe('#ff0000');
    expect(getPixel(dupCommitted.buffer, 1, 4)).toBe('#ff0000');
    expect(countOpaquePixels(dupCommitted.buffer)).toBe(4);
  });

  it('supports Magic Wand same-color and whole-shape modes', () => {
    let buffer = createPixelBuffer(8, 8);
    buffer = setPixel(buffer, 2, 2, '#ff0000');
    buffer = setPixel(buffer, 3, 2, '#ff0000');
    buffer = setPixel(buffer, 4, 2, '#0000ff'); // adjacent different color
    buffer = setPixel(buffer, 7, 7, '#ff0000'); // disconnected same color

    // Clicking empty cell returns null
    expect(createWandSelection(buffer, { x: 0, y: 0 }, false)).toBeNull();

    // Same-color contiguous region
    const sameColor = createWandSelection(buffer, { x: 2, y: 2 }, false);
    expect(sameColor?.basePoints).toHaveLength(2);

    // Shift+Click whole connected opaque shape
    const wholeShape = createWandSelection(buffer, { x: 2, y: 2 }, true);
    expect(wholeShape?.basePoints).toHaveLength(3);

    const deleted = deleteSelectionFromBuffer(buffer, wholeShape!);
    expect(deleted.changed).toBe(true);
    expect(countOpaquePixels(deleted.buffer)).toBe(1);
    expect(getPixel(deleted.buffer, 7, 7)).toBe('#ff0000');
  });

  it('computes clipped selection bounding boxes including translated selections', () => {
    const marquee = createSelectionFromBounds(
      'rectangle',
      { x: 2, y: 3 },
      { x: 5, y: 6 },
      { width: 16, height: 16 },
    )!;
    expect(getSelectionBounds(marquee, { width: 16, height: 16 })).toEqual({
      x: 2,
      y: 3,
      width: 4,
      height: 4,
    });

    // Partially pushed past canvas edge clips cleanly to canvas bounds.
    const moved = translateSelection(marquee, 12, 0);
    expect(getSelectionBounds(moved, { width: 16, height: 16 })).toEqual({
      x: 14,
      y: 3,
      width: 2,
      height: 4,
    });

    // Completely outside canvas returns null.
    const outside = translateSelection(marquee, 20, 0);
    expect(getSelectionBounds(outside, { width: 16, height: 16 })).toBeNull();
  });

  it('selects matching pixels globally across disconnected regions when contiguous is false', () => {
    let buffer = createPixelBuffer(8, 8);
    buffer = setPixel(buffer, 1, 1, '#ff0000');
    buffer = setPixel(buffer, 2, 1, '#ff0000');
    buffer = setPixel(buffer, 6, 6, '#ff0000'); // disconnected same color
    buffer = setPixel(buffer, 5, 5, '#0000ff'); // disconnected different color

    // Contiguous wand selects only the 2 connected red pixels
    const contiguousWand = createWandSelection(buffer, { x: 1, y: 1 }, false, true);
    expect(contiguousWand?.basePoints).toHaveLength(2);

    // Global wand (contiguous = false) selects all 3 red pixels across the layer
    const globalColorWand = createWandSelection(buffer, { x: 1, y: 1 }, false, false);
    expect(globalColorWand?.basePoints).toHaveLength(3);

    // Global whole-shape wand (matchAnyOpaque = true, contiguous = false) selects all 4 opaque pixels
    const globalOpaqueWand = createWandSelection(buffer, { x: 1, y: 1 }, true, false);
    expect(globalOpaqueWand?.basePoints).toHaveLength(4);

    // Clicking transparent pixel still returns null in global mode
    expect(createWandSelection(buffer, { x: 0, y: 0 }, false, false)).toBeNull();
  });
});
