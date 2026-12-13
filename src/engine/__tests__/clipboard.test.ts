import { describe, expect, it } from 'vitest';
import {
  clipboardDataToPixelBuffer,
  copySelectionToClipboard,
  createPastedSelection,
  cutSelectionToClipboard,
} from '../clipboard';
import { countOpaquePixels, createPixelBuffer, getPixel, setPixel } from '../pixelBuffer';
import {
  commitSelectionToBuffer,
  createSelectionFromBounds,
  liftSelectionPixels,
  translateSelection,
} from '../selection';

describe('clipboard', () => {
  it('copies and cuts active selection or tight opaque active layer bounds', () => {
    const empty = createPixelBuffer(8, 8);
    expect(copySelectionToClipboard(empty, null)).toBeNull();

    let buffer = createPixelBuffer(16, 16);
    buffer = setPixel(buffer, 4, 5, '#ff0000');
    buffer = setPixel(buffer, 6, 7, '#00ff00');

    // Copy without selection captures tight opaque bounds (4..6, 5..7 -> 3x3)
    const fullCopy = copySelectionToClipboard(buffer, null);
    expect(fullCopy).not.toBeNull();
    expect(fullCopy?.originX).toBe(4);
    expect(fullCopy?.originY).toBe(5);
    expect(fullCopy?.width).toBe(3);
    expect(fullCopy?.height).toBe(3);

    // Cut with selection removes only selected region
    const sel = createSelectionFromBounds('rectangle', { x: 4, y: 5 }, { x: 4, y: 5 }, buffer);
    const cut = cutSelectionToClipboard(buffer, sel);
    expect(cut.changed).toBe(true);
    expect(cut.clipboard?.width).toBe(1);
    expect(getPixel(cut.buffer, 4, 5)).toBeNull();
    expect(getPixel(cut.buffer, 6, 7)).toBe('#00ff00');
  });

  it('copies floating selection at translated position and pastes smartly across canvas sizes', () => {
    let buffer = createPixelBuffer(16, 16);
    buffer = setPixel(buffer, 2, 2, '#123456');

    const sel = createSelectionFromBounds('rectangle', { x: 2, y: 2 }, { x: 3, y: 3 }, buffer)!;
    const moved = translateSelection(liftSelectionPixels(buffer, sel, false), 10, 10);

    const copied = copySelectionToClipboard(buffer, moved);
    expect(copied?.originX).toBe(12);
    expect(copied?.originY).toBe(12);

    // Paste into same-size canvas preserves exact origin (12, 12)
    const sameSizeTarget = createPixelBuffer(16, 16);
    const pastedSame = createPastedSelection(sameSizeTarget, copied!);
    const committedSame = commitSelectionToBuffer(sameSizeTarget, pastedSame);
    expect(getPixel(committedSame.buffer, 12, 12)).toBe('#123456');

    // Paste into smaller 8x8 canvas centers the 2x2 clipboard at (3, 3)
    const smallTarget = createPixelBuffer(8, 8);
    const pastedSmall = createPastedSelection(smallTarget, copied!);
    const committedSmall = commitSelectionToBuffer(smallTarget, pastedSmall);
    expect(getPixel(committedSmall.buffer, 3, 3)).toBe('#123456');
    expect(countOpaquePixels(clipboardDataToPixelBuffer(copied!))).toBe(1);
  });
});
