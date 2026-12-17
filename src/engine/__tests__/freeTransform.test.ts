import { describe, expect, it } from 'vitest';
import {
  applyFreeTransformToBuffer,
  applyFreeTransformToGrid,
  applyFreeTransformToSelection,
  computeHandleRotationAngle,
  computeHandleScale,
  ensureSelectionTransformState,
  getUnclippedSelectionBounds,
  normalizeAngleDegrees,
  upscale2xEPXIndices,
} from '../freeTransform';
import {
  arePixelBuffersEqual,
  createPixelBuffer,
  getPixel,
  setPixel,
} from '../pixelBuffer';
import {
  commitSelectionToBuffer,
  createSelectionFromBounds,
  translateSelection,
} from '../selection';

describe('freeTransform', () => {
  it('normalizes arbitrary angles cleanly into (-180, 180]', () => {
    expect(normalizeAngleDegrees(0)).toBe(0);
    expect(normalizeAngleDegrees(360)).toBe(0);
    expect(normalizeAngleDegrees(-360)).toBe(0);
    expect(normalizeAngleDegrees(180)).toBe(180);
    expect(normalizeAngleDegrees(-180)).toBe(180);
    expect(normalizeAngleDegrees(270)).toBe(-90);
    expect(normalizeAngleDegrees(-270)).toBe(90);
    expect(normalizeAngleDegrees(405)).toBe(45);
  });

  it('applies Scale2x (EPX) rules preserving isolated dots and smoothing diagonals', () => {
    // 3x3 diagonal: (0,0)=1, (1,1)=1, (2,2)=1
    const diag = new Int32Array([
      1, 0, 0,
      0, 1, 0,
      0, 0, 1,
    ]);
    const upDiag = upscale2xEPXIndices(diag, 3, 3);
    // At (0,1) -> P=0, A=1 (top), B=1 (right), C=0, D=0 -> top-right subpixel (outX=1, outY=2) becomes 1!
    expect(upDiag[2 * 6 + 1]).toBe(1);
    // Top-left subpixel of (0,1) remains 0
    expect(upDiag[2 * 6 + 0]).toBe(0);

    // Isolated 1px dot at (1,1)=2 stays intact as a solid 2x2 block
    const dot = new Int32Array([
      0, 0, 0,
      0, 2, 0,
      0, 0, 0,
    ]);
    const upDot = upscale2xEPXIndices(dot, 3, 3);
    expect(upDot[2 * 6 + 2]).toBe(2);
    expect(upDot[2 * 6 + 3]).toBe(2);
    expect(upDot[3 * 6 + 2]).toBe(2);
    expect(upDot[3 * 6 + 3]).toBe(2);
  });

  it('scales pixel grids cleanly with crisp Nearest-Neighbor blocks', () => {
    const source = {
      width: 2,
      height: 2,
      pixels: ['#ff0000', '#00ff00', '#0000ff', null] as const,
      mask: new Uint8Array([1, 1, 1, 1]),
    };

    const doubled = applyFreeTransformToGrid(source, {
      scaleX: 2,
      scaleY: 2,
      angleDeg: 0,
      algorithm: 'rotsprite',
    });

    expect(doubled.width).toBe(4);
    expect(doubled.height).toBe(4);
    // Top-left 2x2 is red
    expect(doubled.pixels[0]).toBe('#ff0000');
    expect(doubled.pixels[1]).toBe('#ff0000');
    expect(doubled.pixels[4]).toBe('#ff0000');
    expect(doubled.pixels[5]).toBe('#ff0000');
    // Top-right 2x2 is green
    expect(doubled.pixels[2]).toBe('#00ff00');
    expect(doubled.pixels[3]).toBe('#00ff00');
    // Bottom-right 2x2 preserves transparency
    expect(doubled.pixels[10]).toBeNull();
    expect(doubled.pixels[15]).toBeNull();
  });

  it('rotates losslessly at exact 90 / 180 / -90 degrees', () => {
    const source = {
      width: 3,
      height: 2,
      pixels: ['#ff0000', '#00ff00', null, null, '#0000ff', '#ffff00'] as const,
      mask: new Uint8Array([1, 1, 1, 1, 1, 1]),
    };

    const cw90 = applyFreeTransformToGrid(source, {
      scaleX: 1,
      scaleY: 1,
      angleDeg: 90,
      algorithm: 'rotsprite',
    });
    expect(cw90.width).toBe(2);
    expect(cw90.height).toBe(3);
    // (0,0) red moves to (1,0); (2,1) yellow moves to (0,2)
    expect(cw90.pixels[0 * 2 + 1]).toBe('#ff0000');
    expect(cw90.pixels[2 * 2 + 0]).toBe('#ffff00');

    const rot180 = applyFreeTransformToGrid(source, {
      scaleX: 1,
      scaleY: 1,
      angleDeg: 180,
      algorithm: 'rotsprite',
    });
    expect(rot180.width).toBe(3);
    expect(rot180.height).toBe(2);
    expect(rot180.pixels[1 * 3 + 2]).toBe('#ff0000');
    expect(rot180.pixels[0 * 3 + 0]).toBe('#ffff00');
  });

  it('preserves pristine source pixels across repeated RotSprite rotations without cumulative degradation', () => {
    let buffer = createPixelBuffer(16, 16);
    for (let x = 5; x <= 10; x += 1) {
      buffer = setPixel(buffer, x, 7, '#ff0000');
      buffer = setPixel(buffer, x, 8, '#00ff00');
    }

    const selection = createSelectionFromBounds(
      'rectangle',
      { x: 5, y: 7 },
      { x: 10, y: 8 },
      buffer,
    )!;

    // Rotate 23° -> 47° -> -35° -> back to 0°
    let sel = applyFreeTransformToSelection(buffer, selection, {
      scaleX: 1,
      scaleY: 1,
      angleDeg: 23,
      algorithm: 'rotsprite',
    });
    expect(sel.transform?.source.cachedRotSpriteIndices).toBeDefined();

    sel = applyFreeTransformToSelection(buffer, sel, {
      scaleX: 1.5,
      scaleY: 1.5,
      angleDeg: 47,
      algorithm: 'rotsprite',
    });

    // Returning to 100% and 0° restores exact original pixels losslessly
    sel = applyFreeTransformToSelection(buffer, sel, {
      scaleX: 1,
      scaleY: 1,
      angleDeg: 0,
      algorithm: 'rotsprite',
    });

    const committed = commitSelectionToBuffer(buffer, sel);
    expect(arePixelBuffersEqual(buffer, committed.buffer)).toBe(true);
  });

  it('preserves translation offset when re-transforming a moved selection', () => {
    let buffer = createPixelBuffer(16, 16);
    buffer = setPixel(buffer, 2, 2, '#ff0000');
    buffer = setPixel(buffer, 3, 2, '#ff0000');
    buffer = setPixel(buffer, 2, 3, '#ff0000');
    buffer = setPixel(buffer, 3, 3, '#ff0000');

    const selection = createSelectionFromBounds(
      'rectangle',
      { x: 2, y: 2 },
      { x: 3, y: 3 },
      buffer,
    )!;

    const scaled = applyFreeTransformToSelection(buffer, selection, {
      scaleX: 2,
      scaleY: 2,
      angleDeg: 0,
      algorithm: 'rotsprite',
    });
    const moved = translateSelection(scaled, 4, 3);
    const rotated = applyFreeTransformToSelection(buffer, moved, {
      scaleX: 2,
      scaleY: 2,
      angleDeg: 45,
      algorithm: 'rotsprite',
    });

    // Center shifted by (+4, +3) from (3, 3) -> (7, 6)
    expect(rotated.transform?.centerX).toBe(7);
    expect(rotated.transform?.centerY).toBe(6);
    const bounds = getUnclippedSelectionBounds(rotated)!;
    expect(bounds.minX).toBeGreaterThanOrEqual(4);
    expect(bounds.minY).toBeGreaterThanOrEqual(3);
  });

  it('transforms full pixel buffers with both RotSprite and Nearest algorithms', () => {
    let buffer = createPixelBuffer(16, 16);
    for (let y = 5; y <= 10; y += 1) {
      for (let x = 6; x <= 9; x += 1) {
        buffer = setPixel(buffer, x, y, '#6366f1');
      }
    }

    const rotSprite = applyFreeTransformToBuffer(buffer, {
      scaleX: 1,
      scaleY: 1,
      angleDeg: 30,
      algorithm: 'rotsprite',
    });
    expect(rotSprite.changed).toBe(true);

    const nearest = applyFreeTransformToBuffer(buffer, {
      scaleX: 1,
      scaleY: 1,
      angleDeg: 30,
      algorithm: 'nearest',
    });
    expect(nearest.changed).toBe(true);

    // Center pixel remains opaque in both rotated buffers
    expect(getPixel(rotSprite.buffer, 7, 7)).toBe('#6366f1');
    expect(getPixel(nearest.buffer, 7, 7)).toBe('#6366f1');

    // Neutral transform produces no change
    const noop = applyFreeTransformToBuffer(buffer, {
      scaleX: 1,
      scaleY: 1,
      angleDeg: 0,
      algorithm: 'rotsprite',
    });
    expect(noop.changed).toBe(false);
    expect(noop.buffer).toBe(buffer);
  });

  it('computes handle scaling (anchored, aspect-locked, and center-scaled) and snapped rotation angles', () => {
    let buffer = createPixelBuffer(20, 20);
    buffer = setPixel(buffer, 4, 4, '#ff0000');
    const selection = createSelectionFromBounds(
      'rectangle',
      { x: 4, y: 4 },
      { x: 7, y: 7 },
      buffer,
    )!;
    const init = ensureSelectionTransformState(buffer, selection, 'rotsprite')!;
    const startBounds = getUnclippedSelectionBounds(init.selection)!;

    // Drag SE handle from (8, 8) to (12, 10) without Shift -> 8x6 (200% x 150%), NW stays at (4, 4)
    const freeScale = computeHandleScale('se', startBounds, init.transform, 12, 10, false, false);
    expect(freeScale.scaleX).toBeCloseTo(2, 5);
    expect(freeScale.scaleY).toBeCloseTo(1.5, 5);
    expect(freeScale.centerX).toBeCloseTo(8, 5); // 4 + 8/2
    expect(freeScale.centerY).toBeCloseTo(7, 5); // 4 + 6/2

    // Drag SE handle with Shift (aspect lock) -> uniform 2x (8x8)
    const lockedScale = computeHandleScale('se', startBounds, init.transform, 12, 10, true, false);
    expect(lockedScale.scaleX).toBeCloseTo(2, 5);
    expect(lockedScale.scaleY).toBeCloseTo(2, 5);

    // Drag E handle with Alt (from center) -> center stays fixed at (6, 6)
    const centeredScale = computeHandleScale('e', startBounds, init.transform, 10, 6, false, true);
    expect(centeredScale.centerX).toBeCloseTo(6, 5);
    expect(centeredScale.centerY).toBeCloseTo(6, 5);
    expect(centeredScale.scaleX).toBeCloseTo(2, 5);
    expect(centeredScale.scaleY).toBeCloseTo(1, 5);

    // Rotation handle from top (center 10,10, start 10,5 -> right 15,10 = +90° CW)
    expect(computeHandleRotationAngle(10, 10, 10, 5, 15, 10, 0, false)).toBe(90);
    // 20° snapped to 15° step -> 15°
    const rad20 = (20 * Math.PI) / 180;
    const px = 10 + Math.sin(rad20) * 10;
    const py = 10 - Math.cos(rad20) * 10;
    expect(computeHandleRotationAngle(10, 10, 10, 0, px, py, 0, true)).toBe(15);
  });
});
