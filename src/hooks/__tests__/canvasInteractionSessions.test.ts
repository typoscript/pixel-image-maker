import { describe, expect, it } from 'vitest';
import { createCustomBrushFromSelection } from '../../engine/customBrush';
import { createPixelBuffer, getPixel, setPixel } from '../../engine/pixelBuffer';
import type { CanvasToolOptions } from '../../types';
import {
  advanceDragBoundsSession,
  advanceGradientSession,
  advanceLassoSession,
  advanceMoveSelectionSession,
  advanceRotateSelectionSession,
  advanceScaleSelectionSession,
  advanceShadeSession,
  advanceStrokeSession,
  commitLassoSession,
  commitMarqueeSession,
  resolveWandSelection,
  startGradientSession,
  startLassoSession,
  startMarqueeSession,
  startMoveSelectionSession,
  startRotateSelectionSession,
  startScaleSelectionSession,
  startShadeSession,
  startStrokeSession,
} from '../canvasInteractionSessions';

const BASE_TOOL_OPTIONS: CanvasToolOptions = {
  activeTool: 'pencil',
  brushSize: 1,
  pixelPerfect: false,
  ditherMode: false,
  shadeMode: 'darken',
  shadeHueShift: true,
  shapeFillMode: 'outline',
  selectionShape: 'rectangle',
  symmetryMode: 'none',
  activeColor: '#ff0000',
  showGrid: true,
  majorGridInterval: 0,
};

describe('canvasInteractionSessions', () => {
  it('tracks marquee drag bounds and commits a selection', () => {
    const marquee = startMarqueeSession('rectangle', { x: 1, y: 1 }, false);
    expect(advanceDragBoundsSession(marquee, { x: 1, y: 1 }, false)).toBe(false);
    expect(advanceDragBoundsSession(marquee, { x: 4, y: 2 }, false)).toBe(true);
    expect(marquee.end).toEqual({ x: 4, y: 2 });

    // Enabling Shift snaps to square bounds on commit.
    expect(advanceDragBoundsSession(marquee, { x: 4, y: 2 }, true)).toBe(true);
    const selection = commitMarqueeSession(marquee, { width: 8, height: 8 });
    expect(selection).not.toBeNull();
    expect(selection?.basePoints.length).toBe(16); // 4x4 square
  });

  it('lifts and translates floating selection pixels during move-selection', () => {
    let buffer = createPixelBuffer(8, 8);
    buffer = setPixel(buffer, 2, 2, '#00ff00');
    const marquee = startMarqueeSession('rectangle', { x: 2, y: 2 }, false);
    const selection = commitMarqueeSession(marquee, { width: 8, height: 8 })!;

    const moveSession = startMoveSelectionSession(
      buffer,
      selection,
      { x: 2, y: 2 },
      false,
    );
    expect(moveSession.selection.floatingPixels).toEqual(['#00ff00']);
    expect(getPixel(moveSession.selection.baseLayerBuffer!, 2, 2)).toBeNull();

    expect(advanceMoveSelectionSession(moveSession, { x: 2, y: 2 })).toBe(false);
    expect(advanceMoveSelectionSession(moveSession, { x: 5, y: 4 })).toBe(true);
    expect(moveSession.selection.offsetX).toBe(3);
    expect(moveSession.selection.offsetY).toBe(2);
  });

  it('resolves wand selection against committed floating pixels when needed', () => {
    let buffer = createPixelBuffer(8, 8);
    buffer = setPixel(buffer, 1, 1, '#112233');
    const marquee = startMarqueeSession('rectangle', { x: 1, y: 1 }, false);
    const selection = commitMarqueeSession(marquee, { width: 8, height: 8 })!;
    const moveSession = startMoveSelectionSession(
      buffer,
      selection,
      { x: 1, y: 1 },
      false,
    );
    advanceMoveSelectionSession(moveSession, { x: 4, y: 4 });

    // Clicking the newly translated floating pixel position selects it after implicit commit.
    const wand = resolveWandSelection(
      buffer,
      moveSession.selection,
      { x: 4, y: 4 },
      false,
    );
    expect(wand).not.toBeNull();
    expect(wand?.basePoints).toEqual([{ x: 4, y: 4 }]);
  });

  it('applies Pixel-Perfect filtering during pencil strokes and single-pass shading during shade strokes', () => {
    const empty = createPixelBuffer(8, 8);
    const ppOptions: CanvasToolOptions = {
      ...BASE_TOOL_OPTIONS,
      pixelPerfect: true,
    };
    const stroke = startStrokeSession(empty, false, 'pencil', { x: 1, y: 1 }, ppOptions);
    advanceStrokeSession(stroke, { x: 2, y: 1 }, false, ppOptions);
    advanceStrokeSession(stroke, { x: 2, y: 2 }, false, ppOptions);

    // L-corner pixel (2, 1) is removed by Pixel-Perfect mode.
    expect(getPixel(stroke.draftBuffer, 1, 1)).toBe('#ff0000');
    expect(getPixel(stroke.draftBuffer, 2, 1)).toBeNull();
    expect(getPixel(stroke.draftBuffer, 2, 2)).toBe('#ff0000');

    let shadeBuffer = createPixelBuffer(8, 8);
    shadeBuffer = setPixel(shadeBuffer, 3, 3, '#808080');
    const shade = startShadeSession(
      shadeBuffer,
      { x: 3, y: 3 },
      false,
      BASE_TOOL_OPTIONS,
    );
    const afterFirstPass = getPixel(shade.draftBuffer, 3, 3);
    expect(afterFirstPass).not.toBe('#808080');

    // Re-visiting the same pixel within one stroke does not double-shade it.
    expect(advanceShadeSession(shade, { x: 3, y: 3 }, BASE_TOOL_OPTIONS)).toBe(false);
    expect(getPixel(shade.draftBuffer, 3, 3)).toBe(afterFirstPass);
  });

  it('connects straight lines from a previous anchor on Shift+Click for pencil, eraser, and shade', () => {
    const empty = createPixelBuffer(8, 8);
    const penLine = startStrokeSession(
      empty,
      false,
      'pencil',
      { x: 5, y: 1 },
      BASE_TOOL_OPTIONS,
      { x: 1, y: 1 },
    );
    expect(penLine.changed).toBe(true);
    for (let x = 1; x <= 5; x += 1) {
      expect(getPixel(penLine.draftBuffer, x, 1)).toBe('#ff0000');
    }

    // Shift+Click eraser clears the entire straight segment between anchor and click.
    const erasedLine = startStrokeSession(
      penLine.draftBuffer,
      false,
      'eraser',
      { x: 5, y: 1 },
      BASE_TOOL_OPTIONS,
      { x: 2, y: 1 },
    );
    expect(getPixel(erasedLine.draftBuffer, 1, 1)).toBe('#ff0000');
    for (let x = 2; x <= 5; x += 1) {
      expect(getPixel(erasedLine.draftBuffer, x, 1)).toBeNull();
    }

    // Shift+Click shade darkens every opaque pixel along the straight line once.
    let bar = createPixelBuffer(8, 8);
    for (let x = 1; x <= 4; x += 1) {
      bar = setPixel(bar, x, 3, '#808080');
    }
    const shadedLine = startShadeSession(
      bar,
      { x: 4, y: 3 },
      false,
      BASE_TOOL_OPTIONS,
      { x: 1, y: 3 },
    );
    expect(shadedLine.changed).toBe(true);
    for (let x = 1; x <= 4; x += 1) {
      expect(getPixel(shadedLine.draftBuffer, x, 3)).not.toBe('#808080');
    }
  });

  it('forwards non-contiguous global mode in resolveWandSelection', () => {
    let buffer = createPixelBuffer(8, 8);
    buffer = setPixel(buffer, 1, 1, '#ff0000');
    buffer = setPixel(buffer, 6, 6, '#ff0000');

    const contiguous = resolveWandSelection(buffer, null, { x: 1, y: 1 }, false, true);
    expect(contiguous?.basePoints).toHaveLength(1);

    const global = resolveWandSelection(buffer, null, { x: 1, y: 1 }, false, false);
    expect(global?.basePoints).toHaveLength(2);
  });

  it('previews and updates non-destructive pixel dither gradients across drag moves', () => {
    const base = createPixelBuffer(16, 8);
    const gradientOptions: CanvasToolOptions = {
      ...BASE_TOOL_OPTIONS,
      activeTool: 'gradient',
      activeColor: '#ff0000',
      secondaryColor: '#0000ff',
      gradientType: 'linear',
      gradientDither: 'bayer4x4',
      gradientToTransparent: false,
    };

    const session = startGradientSession(
      base,
      false,
      { x: 0, y: 0 },
      false,
      gradientOptions,
    );
    expect(session.changed).toBe(true);
    expect(getPixel(session.draftBuffer, 0, 0)).toBe('#ff0000');

    const advanced = advanceGradientSession(
      session,
      { x: 15, y: 0 },
      true,
      false,
      gradientOptions,
    );
    expect(advanced).toBe(true);
    expect(getPixel(session.draftBuffer, 0, 0)).toBe('#ff0000');
    expect(getPixel(session.draftBuffer, 15, 0)).toBe('#0000ff');
    // Base buffer remains untouched until commit
    expect(getPixel(base, 0, 0)).toBeNull();
  });

  it('scales and rotates selections non-destructively via scale-selection and rotate-selection sessions', () => {
    let buffer = createPixelBuffer(16, 16);
    for (let y = 4; y <= 7; y += 1) {
      for (let x = 4; x <= 7; x += 1) {
        buffer = setPixel(buffer, x, y, '#6366f1');
      }
    }

    const marquee = startMarqueeSession('rectangle', { x: 4, y: 4 }, false);
    advanceDragBoundsSession(marquee, { x: 7, y: 7 }, false);
    const selection = commitMarqueeSession(marquee, { width: 16, height: 16 })!;

    const scaleSession = startScaleSelectionSession(
      buffer,
      selection,
      'se',
      { x: 8, y: 8 },
      'rotsprite',
      false,
      false,
    )!;
    expect(scaleSession.kind).toBe('scale-selection');
    expect(advanceScaleSelectionSession(scaleSession, { x: 12, y: 12 }, true, false)).toBe(true);
    expect(scaleSession.selection.transform?.scaleX).toBeCloseTo(2, 5);
    expect(scaleSession.selection.transform?.scaleY).toBeCloseTo(2, 5);
    expect(scaleSession.hudText).toContain('8x8');

    const rotateSession = startRotateSelectionSession(
      buffer,
      scaleSession.selection,
      { x: 8, y: 0 },
      'rotsprite',
      true,
    )!;
    expect(rotateSession.kind).toBe('rotate-selection');
    // Drag pointer to the right of center (8, 8) -> +90° snapped
    expect(advanceRotateSelectionSession(rotateSession, { x: 16, y: 8 }, true)).toBe(true);
    expect(rotateSession.selection.transform?.angleDeg).toBe(90);
    expect(rotateSession.hudText).toContain('90°');
  });

  it('tracks Lasso selection, boolean Add/Subtract marquee, and Custom Stamp Brush strokes', () => {
    const bounds = { width: 12, height: 12 };
    const lasso = startLassoSession({ x: 2, y: 2 });
    advanceLassoSession(lasso, { x: 5, y: 2 });
    advanceLassoSession(lasso, { x: 5, y: 5 });
    advanceLassoSession(lasso, { x: 2, y: 5 });
    const lassoSelection = commitLassoSession(lasso, bounds)!;
    expect(lassoSelection.shape).toBe('lasso');
    expect(lassoSelection.basePoints).toHaveLength(16);

    // Subtract inner 2x2 using marquee subtract mode -> 12 px remaining
    const subMarquee = startMarqueeSession(
      'rectangle',
      { x: 3, y: 3 },
      false,
      'subtract',
      lassoSelection,
    );
    advanceDragBoundsSession(subMarquee, { x: 4, y: 4 }, false);
    const punched = commitMarqueeSession(subMarquee, bounds)!;
    expect(punched.basePoints).toHaveLength(12);

    // Custom Stamp Brush stroke stamps multi-color pixels along drag
    let src = createPixelBuffer(8, 8);
    src = setPixel(src, 0, 0, '#ff0000');
    src = setPixel(src, 1, 0, '#00ff00');
    const brushSel = commitMarqueeSession(
      {
        ...startMarqueeSession('rectangle', { x: 0, y: 0 }, false),
        end: { x: 1, y: 0 },
      },
      { width: 8, height: 8 },
    )!;
    const customBrush = createCustomBrushFromSelection(src, brushSel)!;
    const stampOptions: CanvasToolOptions = {
      ...BASE_TOOL_OPTIONS,
      customBrush,
    };

    const stampStroke = startStrokeSession(
      createPixelBuffer(8, 8),
      false,
      'pencil',
      { x: 2, y: 2 },
      stampOptions,
    );
    expect(getPixel(stampStroke.draftBuffer, 2, 2)).toBe('#ff0000');
    expect(getPixel(stampStroke.draftBuffer, 3, 2)).toBe('#00ff00');
    advanceStrokeSession(stampStroke, { x: 2, y: 5 }, false, stampOptions);
    expect(getPixel(stampStroke.draftBuffer, 2, 5)).toBe('#ff0000');
    expect(getPixel(stampStroke.draftBuffer, 3, 5)).toBe('#00ff00');
  });
});
