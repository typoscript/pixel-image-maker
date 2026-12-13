import { describe, expect, it } from 'vitest';
import {
  arePixelBuffersEqual,
  createPixelBuffer,
  getPixel,
  setPixel,
} from '../pixelBuffer';
import { commitSelectionToBuffer, createSelectionFromBounds } from '../selection';
import { transformPixelBuffer, transformSelection } from '../transform';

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
});
