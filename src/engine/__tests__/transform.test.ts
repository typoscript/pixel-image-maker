import { describe, expect, it } from 'vitest';
import {
  arePixelBuffersEqual,
  createPixelBuffer,
  getPixel,
  setPixel,
} from '../pixelBuffer';
import { commitSelectionToBuffer, createSelectionFromBounds } from '../selection';
import {
  transformPixelBuffer,
  transformSelection,
  wrapOffsetPixelBuffer,
} from '../transform';

describe('transform', () => {
  it('flips and rotates a square pixel buffer losslessly', () => {
    let buffer = createPixelBuffer(8, 8);
    buffer = setPixel(buffer, 1, 0, '#ff0000');

    const flippedH = transformPixelBuffer(buffer, 'flip-h');
    expect(flippedH.changed).toBe(true);
    expect(getPixel(flippedH.buffer, 6, 0)).toBe('#ff0000');

    const flippedV = transformPixelBuffer(buffer, 'flip-v');
    expect(getPixel(flippedV.buffer, 1, 7)).toBe('#ff0000');

    // Four 90-degree CW rotations return the exact original buffer
    let rotated = buffer;
    for (let i = 0; i < 4; i += 1) {
      rotated = transformPixelBuffer(rotated, 'rotate-cw').buffer;
    }
    expect(arePixelBuffersEqual(buffer, rotated)).toBe(true);

    // CW followed by CCW is an exact inverse
    const cw = transformPixelBuffer(buffer, 'rotate-cw').buffer;
    const back = transformPixelBuffer(cw, 'rotate-ccw').buffer;
    expect(arePixelBuffersEqual(buffer, back)).toBe(true);
  });

  it('rotates rectangular selections with mixed odd/even dimensions without drift', () => {
    let buffer = createPixelBuffer(16, 16);
    // 5x4 rectangular selection containing a distinctive L-shape
    buffer = setPixel(buffer, 5, 6, '#ff0000');
    buffer = setPixel(buffer, 9, 6, '#00ff00');
    buffer = setPixel(buffer, 5, 9, '#0000ff');

    const initialSelection = createSelectionFromBounds(
      'rectangle',
      { x: 5, y: 6 },
      { x: 9, y: 9 },
      buffer,
    )!;

    let sel = initialSelection;
    for (let i = 0; i < 4; i += 1) {
      sel = transformSelection(buffer, sel, 'rotate-cw');
    }

    const roundTripped = commitSelectionToBuffer(buffer, sel);
    expect(arePixelBuffersEqual(buffer, roundTripped.buffer)).toBe(true);

    // CW followed by CCW returns exact original positions
    const cwSel = transformSelection(buffer, initialSelection, 'rotate-cw');
    const ccwBack = transformSelection(buffer, cwSel, 'rotate-ccw');
    const backCommitted = commitSelectionToBuffer(buffer, ccwBack);
    expect(arePixelBuffersEqual(buffer, backCommitted.buffer)).toBe(true);
  });

  it('cyclically wraps pixels across edges for seamless tile editing', () => {
    let buffer = createPixelBuffer(8, 8);
    buffer = setPixel(buffer, 0, 0, '#ff0000');
    buffer = setPixel(buffer, 7, 7, '#00ff00');

    // No-op shift returns original buffer reference
    const noop = wrapOffsetPixelBuffer(buffer, 0, 8);
    expect(noop.changed).toBe(false);
    expect(noop.buffer).toBe(buffer);

    // Shift +1, +1 wraps (7, 7) -> (0, 0) and (0, 0) -> (1, 1)
    const shifted = wrapOffsetPixelBuffer(buffer, 1, 1);
    expect(shifted.changed).toBe(true);
    expect(getPixel(shifted.buffer, 1, 1)).toBe('#ff0000');
    expect(getPixel(shifted.buffer, 0, 0)).toBe('#00ff00');

    // Negative shift -1, -1 restores exact original buffer
    const restored = wrapOffsetPixelBuffer(shifted.buffer, -1, -1);
    expect(arePixelBuffersEqual(buffer, restored.buffer)).toBe(true);

    // Two 50% shifts on even dimensions return the exact original buffer
    const half1 = wrapOffsetPixelBuffer(buffer, 4, 4).buffer;
    expect(getPixel(half1, 4, 4)).toBe('#ff0000');
    expect(getPixel(half1, 3, 3)).toBe('#00ff00');
    const half2 = wrapOffsetPixelBuffer(half1, 4, 4).buffer;
    expect(arePixelBuffersEqual(buffer, half2)).toBe(true);
  });
});
