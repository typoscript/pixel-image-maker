/**
 * Pure TypeScript pointer-session state types and transition helpers extracted from
 * `useCanvasInteraction.ts` (zero React dependencies).
 */

import { applyDitherGradient } from '../engine/dither';
import {
  applyFreeTransformToSelection,
  computeHandleRotationAngle,
  computeHandleScale,
  ensureSelectionTransformState,
  getUnclippedSelectionBounds,
} from '../engine/freeTransform';
import type { UnclippedBounds } from '../engine/freeTransform';
import {
  applyDrawingTool,
  drawPixelPoints,
  filterPixelPerfectPoints,
  getBresenhamLinePoints,
  getShapePixels,
} from '../engine/drawingTools';
import { getPixel } from '../engine/pixelBuffer';
import {
  commitSelectionToBuffer,
  createSelectionFromBounds,
  createWandSelection,
  liftSelectionPixels,
} from '../engine/selection';
import { shadeStrokeSegment } from '../engine/shading';
import { expandPointsWithSymmetry } from '../engine/symmetry';
import type {
  CanvasPreviewOverlay,
  CanvasToolOptions,
  FreeTransformAlgorithm,
  GridDimensions,
  GridPoint,
  LayerStack,
  PixelBuffer,
  PixelSelection,
  SelectionHandleId,
  SelectionShape,
  SelectionTransformState,
  ShadeMode,
  ShapeTool,
} from '../types';

export type StrokeSession = {
  kind: 'stroke';
  tool: 'pencil' | 'eraser';
  baseBuffer: PixelBuffer;
  draftBuffer: PixelBuffer;
  rawPath: GridPoint[];
  usePixelPerfect: boolean;
  lastPoint: GridPoint | null;
  changed: boolean;
};

export type ShadeSession = {
  kind: 'shade';
  mode: ShadeMode;
  draftBuffer: PixelBuffer;
  visitedIndices: Set<number>;
  lastPoint: GridPoint | null;
  changed: boolean;
};

export type ShapeSession = {
  kind: 'shape';
  tool: ShapeTool;
  start: GridPoint;
  end: GridPoint;
  shiftPressed: boolean;
};

export type MarqueeSession = {
  kind: 'marquee';
  shape: SelectionShape;
  start: GridPoint;
  end: GridPoint;
  shiftPressed: boolean;
};

export type GradientSession = {
  kind: 'gradient';
  start: GridPoint;
  end: GridPoint;
  shiftPressed: boolean;
  baseBuffer: PixelBuffer;
  draftBuffer: PixelBuffer;
  changed: boolean;
};

export type MoveSelectionSession = {
  kind: 'move-selection';
  selection: PixelSelection;
  dragOrigin: GridPoint;
  startOffsetX: number;
  startOffsetY: number;
};

export type ScaleSelectionSession = {
  kind: 'scale-selection';
  handle: Exclude<SelectionHandleId, 'rotate'>;
  baseLayerBuffer: PixelBuffer;
  startSelection: PixelSelection;
  startBounds: UnclippedBounds;
  startTransform: SelectionTransformState;
  algorithm: FreeTransformAlgorithm;
  selection: PixelSelection;
  lastPointer: GridPoint;
  shiftPressed: boolean;
  altPressed: boolean;
  hudText: string;
};

export type RotateSelectionSession = {
  kind: 'rotate-selection';
  baseLayerBuffer: PixelBuffer;
  startSelection: PixelSelection;
  startTransform: SelectionTransformState;
  startPointer: GridPoint;
  algorithm: FreeTransformAlgorithm;
  selection: PixelSelection;
  lastPointer: GridPoint;
  shiftPressed: boolean;
  hudText: string;
};

export type InteractionSession =
  | { kind: 'idle' }
  | { kind: 'sample' }
  | StrokeSession
  | ShadeSession
  | ShapeSession
  | GradientSession
  | MarqueeSession
  | MoveSelectionSession
  | ScaleSelectionSession
  | RotateSelectionSession;

export const IDLE_SESSION: InteractionSession = { kind: 'idle' };
export const SHAPE_PREVIEW_ALPHA = 0.72;

export function buildShapePreviewOverlay(
  session: ShapeSession,
  layerStack: LayerStack,
  activeLayerBuffer: PixelBuffer,
  activeLayerAlphaLock: boolean,
  toolOptions: CanvasToolOptions,
): CanvasPreviewOverlay {
  const basePreviewPoints = getShapePixels(
    session.tool,
    session.start,
    session.end,
    toolOptions.shapeFillMode,
    session.shiftPressed,
  );
  const rawPreviewPoints = expandPointsWithSymmetry(
    basePreviewPoints,
    layerStack,
    toolOptions.symmetryMode,
  );
  const previewPoints = activeLayerAlphaLock
    ? rawPreviewPoints.filter(
        (point) => getPixel(activeLayerBuffer, point.x, point.y) !== null,
      )
    : rawPreviewPoints;

  return {
    points: previewPoints,
    color: toolOptions.activeColor,
    alpha: SHAPE_PREVIEW_ALPHA,
  };
}

export function commitShapeSessionBuffer(
  session: ShapeSession,
  activeLayerBuffer: PixelBuffer,
  activeLayerAlphaLock: boolean,
  toolOptions: CanvasToolOptions,
) {
  const finalPoints = getShapePixels(
    session.tool,
    session.start,
    session.end,
    toolOptions.shapeFillMode,
    session.shiftPressed,
  );
  return drawPixelPoints(
    activeLayerBuffer,
    finalPoints,
    toolOptions.activeColor,
    toolOptions.symmetryMode,
    activeLayerAlphaLock,
  );
}

export function startMarqueeSession(
  shape: SelectionShape,
  point: GridPoint,
  shiftPressed: boolean,
): MarqueeSession {
  return {
    kind: 'marquee',
    shape,
    start: point,
    end: point,
    shiftPressed,
  };
}

export function advanceDragBoundsSession(
  session: ShapeSession | MarqueeSession,
  clampedPoint: GridPoint,
  shiftPressed: boolean,
): boolean {
  const pointChanged =
    session.end.x !== clampedPoint.x || session.end.y !== clampedPoint.y;
  const shiftChanged = session.shiftPressed !== shiftPressed;
  if (!pointChanged && !shiftChanged) {
    return false;
  }
  session.end = clampedPoint;
  session.shiftPressed = shiftPressed;
  return true;
}

export function commitMarqueeSession(
  session: MarqueeSession,
  bounds: GridDimensions,
): PixelSelection | null {
  return createSelectionFromBounds(
    session.shape,
    session.start,
    session.end,
    bounds,
    session.shiftPressed,
  );
}

export function resolveWandSelection(
  activeLayerBuffer: PixelBuffer,
  existingSelection: PixelSelection | null,
  point: GridPoint,
  wholeShape: boolean,
  contiguous: boolean = true,
): PixelSelection | null {
  const sourceBuffer =
    existingSelection && existingSelection.floatingPixels !== null
      ? commitSelectionToBuffer(activeLayerBuffer, existingSelection).buffer
      : activeLayerBuffer;
  return createWandSelection(sourceBuffer, point, wholeShape, contiguous);
}

export function startMoveSelectionSession(
  activeLayerBuffer: PixelBuffer,
  selection: PixelSelection,
  dragOrigin: GridPoint,
  duplicate: boolean,
): MoveSelectionSession {
  const lifted = liftSelectionPixels(activeLayerBuffer, selection, duplicate);
  return {
    kind: 'move-selection',
    selection: lifted,
    dragOrigin,
    startOffsetX: lifted.offsetX,
    startOffsetY: lifted.offsetY,
  };
}

export function advanceMoveSelectionSession(
  session: MoveSelectionSession,
  rawPoint: GridPoint,
): boolean {
  const nextOffsetX = session.startOffsetX + (rawPoint.x - session.dragOrigin.x);
  const nextOffsetY = session.startOffsetY + (rawPoint.y - session.dragOrigin.y);
  if (
    nextOffsetX === session.selection.offsetX &&
    nextOffsetY === session.selection.offsetY
  ) {
    return false;
  }
  session.selection = {
    ...session.selection,
    offsetX: nextOffsetX,
    offsetY: nextOffsetY,
  };
  return true;
}

export function startScaleSelectionSession(
  activeLayerBuffer: PixelBuffer,
  selection: PixelSelection,
  handle: Exclude<SelectionHandleId, 'rotate'>,
  pointer: GridPoint,
  algorithm: FreeTransformAlgorithm,
  shiftPressed: boolean,
  altPressed: boolean,
): ScaleSelectionSession | null {
  const initialized = ensureSelectionTransformState(
    activeLayerBuffer,
    selection,
    algorithm,
  );
  if (!initialized) {
    return null;
  }
  const startBounds = getUnclippedSelectionBounds(initialized.selection);
  if (!startBounds) {
    return null;
  }

  return {
    kind: 'scale-selection',
    handle,
    baseLayerBuffer: activeLayerBuffer,
    startSelection: initialized.selection,
    startBounds,
    startTransform: initialized.transform,
    algorithm,
    selection: initialized.selection,
    lastPointer: pointer,
    shiftPressed,
    altPressed,
    hudText: `${startBounds.width}x${startBounds.height}`,
  };
}

export function advanceScaleSelectionSession(
  session: ScaleSelectionSession,
  pointer: GridPoint,
  shiftPressed: boolean,
  altPressed: boolean,
): boolean {
  const pointerChanged =
    Math.abs(session.lastPointer.x - pointer.x) > 1e-4 ||
    Math.abs(session.lastPointer.y - pointer.y) > 1e-4;
  const modifiersChanged =
    session.shiftPressed !== shiftPressed || session.altPressed !== altPressed;
  if (!pointerChanged && !modifiersChanged) {
    return false;
  }

  session.lastPointer = pointer;
  session.shiftPressed = shiftPressed;
  session.altPressed = altPressed;

  const computed = computeHandleScale(
    session.handle,
    session.startBounds,
    session.startTransform,
    pointer.x,
    pointer.y,
    shiftPressed,
    altPressed,
  );

  const nextSelection = applyFreeTransformToSelection(
    session.baseLayerBuffer,
    session.startSelection,
    {
      scaleX: computed.scaleX,
      scaleY: computed.scaleY,
      angleDeg: session.startTransform.angleDeg,
      algorithm: session.algorithm,
    },
    {
      centerX: computed.centerX,
      centerY: computed.centerY,
    },
  );

  const pctX = Math.round(computed.scaleX * 100);
  const pctY = Math.round(computed.scaleY * 100);
  session.selection = nextSelection;
  session.hudText = `${computed.targetWidth}x${computed.targetHeight} (${pctX}% × ${pctY}%)`;
  return true;
}

export function startRotateSelectionSession(
  activeLayerBuffer: PixelBuffer,
  selection: PixelSelection,
  pointer: GridPoint,
  algorithm: FreeTransformAlgorithm,
  shiftPressed: boolean,
): RotateSelectionSession | null {
  const initialized = ensureSelectionTransformState(
    activeLayerBuffer,
    selection,
    algorithm,
  );
  if (!initialized) {
    return null;
  }

  const startAngle = Math.round(initialized.transform.angleDeg);
  return {
    kind: 'rotate-selection',
    baseLayerBuffer: activeLayerBuffer,
    startSelection: initialized.selection,
    startTransform: initialized.transform,
    startPointer: pointer,
    algorithm,
    selection: initialized.selection,
    lastPointer: pointer,
    shiftPressed,
    hudText: `${startAngle}° (${algorithm === 'rotsprite' ? 'RotSprite' : 'Nearest'})`,
  };
}

export function advanceRotateSelectionSession(
  session: RotateSelectionSession,
  pointer: GridPoint,
  shiftPressed: boolean,
): boolean {
  const pointerChanged =
    Math.abs(session.lastPointer.x - pointer.x) > 1e-4 ||
    Math.abs(session.lastPointer.y - pointer.y) > 1e-4;
  const shiftChanged = session.shiftPressed !== shiftPressed;
  if (!pointerChanged && !shiftChanged) {
    return false;
  }

  session.lastPointer = pointer;
  session.shiftPressed = shiftPressed;

  const nextAngle = computeHandleRotationAngle(
    session.startTransform.centerX,
    session.startTransform.centerY,
    session.startPointer.x,
    session.startPointer.y,
    pointer.x,
    pointer.y,
    session.startTransform.angleDeg,
    shiftPressed,
  );

  const currentAngle = session.selection.transform?.angleDeg ?? session.startTransform.angleDeg;
  if (Math.abs(nextAngle - currentAngle) < 1e-6 && !shiftChanged) {
    return false;
  }

  const nextSelection = applyFreeTransformToSelection(
    session.baseLayerBuffer,
    session.startSelection,
    {
      scaleX: session.startTransform.scaleX,
      scaleY: session.startTransform.scaleY,
      angleDeg: nextAngle,
      algorithm: session.algorithm,
    },
    {
      centerX: session.startTransform.centerX,
      centerY: session.startTransform.centerY,
    },
  );

  session.selection = nextSelection;
  session.hudText = `${nextAngle}° (${session.algorithm === 'rotsprite' ? 'RotSprite' : 'Nearest'})`;
  return true;
}

export function startGradientSession(
  activeLayerBuffer: PixelBuffer,
  activeLayerAlphaLock: boolean,
  point: GridPoint,
  shiftPressed: boolean,
  toolOptions: CanvasToolOptions,
): GradientSession {
  const result = applyDitherGradient(activeLayerBuffer, point, point, {
    startColor: toolOptions.activeColor,
    endColor: toolOptions.gradientToTransparent
      ? null
      : (toolOptions.secondaryColor ?? '#ffffff'),
    gradientType: toolOptions.gradientType ?? 'linear',
    ditherMatrix: toolOptions.gradientDither ?? 'bayer4x4',
    constrainAngle: shiftPressed,
    alphaLock: activeLayerAlphaLock,
  });

  return {
    kind: 'gradient',
    start: point,
    end: point,
    shiftPressed,
    baseBuffer: activeLayerBuffer,
    draftBuffer: result.buffer,
    changed: result.changed,
  };
}

export function advanceGradientSession(
  session: GradientSession,
  clampedPoint: GridPoint,
  shiftPressed: boolean,
  activeLayerAlphaLock: boolean,
  toolOptions: CanvasToolOptions,
): boolean {
  const pointChanged =
    session.end.x !== clampedPoint.x || session.end.y !== clampedPoint.y;
  const shiftChanged = session.shiftPressed !== shiftPressed;
  if (!pointChanged && !shiftChanged) {
    return false;
  }

  session.end = clampedPoint;
  session.shiftPressed = shiftPressed;

  const result = applyDitherGradient(session.baseBuffer, session.start, session.end, {
    startColor: toolOptions.activeColor,
    endColor: toolOptions.gradientToTransparent
      ? null
      : (toolOptions.secondaryColor ?? '#ffffff'),
    gradientType: toolOptions.gradientType ?? 'linear',
    ditherMatrix: toolOptions.gradientDither ?? 'bayer4x4',
    constrainAngle: session.shiftPressed,
    alphaLock: activeLayerAlphaLock,
  });
  session.draftBuffer = result.buffer;
  session.changed = result.changed;
  return true;
}

export function startShadeSession(
  activeLayerBuffer: PixelBuffer,
  point: GridPoint,
  altKey: boolean,
  toolOptions: CanvasToolOptions,
  connectFrom?: GridPoint,
): ShadeSession {
  const effectiveMode: ShadeMode = altKey
    ? toolOptions.shadeMode === 'darken'
      ? 'lighten'
      : 'darken'
    : toolOptions.shadeMode;
  const visitedIndices = new Set<number>();
  const initialShade = shadeStrokeSegment(
    activeLayerBuffer,
    connectFrom ?? point,
    point,
    { mode: effectiveMode, hueShift: toolOptions.shadeHueShift },
    visitedIndices,
    toolOptions.symmetryMode,
    toolOptions.brushSize,
    toolOptions.ditherMode,
    toolOptions.ditherPattern ?? 'bayer2x2',
  );

  return {
    kind: 'shade',
    mode: effectiveMode,
    draftBuffer: initialShade.buffer,
    visitedIndices,
    lastPoint: point,
    changed: initialShade.changed,
  };
}

export function advanceShadeSession(
  session: ShadeSession,
  point: GridPoint,
  toolOptions: CanvasToolOptions,
): boolean {
  const nextShade = shadeStrokeSegment(
    session.draftBuffer,
    session.lastPoint ?? point,
    point,
    { mode: session.mode, hueShift: toolOptions.shadeHueShift },
    session.visitedIndices,
    toolOptions.symmetryMode,
    toolOptions.brushSize,
    toolOptions.ditherMode,
    toolOptions.ditherPattern ?? 'bayer2x2',
  );
  session.draftBuffer = nextShade.buffer;
  session.lastPoint = point;
  if (nextShade.changed) {
    session.changed = true;
    return true;
  }
  return false;
}

export function startStrokeSession(
  activeLayerBuffer: PixelBuffer,
  activeLayerAlphaLock: boolean,
  tool: 'pencil' | 'eraser',
  point: GridPoint,
  toolOptions: CanvasToolOptions,
  connectFrom?: GridPoint,
): StrokeSession {
  const usePixelPerfect =
    tool === 'pencil' &&
    toolOptions.pixelPerfect &&
    toolOptions.brushSize === 1 &&
    !toolOptions.ditherMode;

  if (usePixelPerfect && connectFrom) {
    const linePoints = getBresenhamLinePoints(connectFrom, point);
    const cleanPoints = filterPixelPerfectPoints(linePoints);
    const initialResult = drawPixelPoints(
      activeLayerBuffer,
      cleanPoints,
      toolOptions.activeColor,
      toolOptions.symmetryMode,
      activeLayerAlphaLock,
    );

    return {
      kind: 'stroke',
      tool,
      baseBuffer: activeLayerBuffer,
      draftBuffer: initialResult.buffer,
      rawPath: linePoints,
      usePixelPerfect,
      lastPoint: point,
      changed: initialResult.changed,
    };
  }

  const initialResult = applyDrawingTool(
    activeLayerBuffer,
    tool,
    point,
    toolOptions.activeColor,
    connectFrom,
    toolOptions.shapeFillMode,
    false,
    toolOptions.symmetryMode,
    toolOptions.brushSize,
    activeLayerAlphaLock,
    toolOptions.ditherMode,
    true,
    toolOptions.ditherPattern ?? 'bayer2x2',
  );

  return {
    kind: 'stroke',
    tool,
    baseBuffer: activeLayerBuffer,
    draftBuffer: initialResult.buffer,
    rawPath: [point],
    usePixelPerfect,
    lastPoint: point,
    changed: initialResult.changed,
  };
}

export function advanceStrokeSession(
  session: StrokeSession,
  point: GridPoint,
  activeLayerAlphaLock: boolean,
  toolOptions: CanvasToolOptions,
): boolean {
  if (session.usePixelPerfect) {
    const segmentPoints = session.lastPoint
      ? getBresenhamLinePoints(session.lastPoint, point)
      : [point];
    for (const segPoint of segmentPoints) {
      const tail = session.rawPath[session.rawPath.length - 1];
      if (!tail || tail.x !== segPoint.x || tail.y !== segPoint.y) {
        session.rawPath.push(segPoint);
      }
    }

    const cleanPoints = filterPixelPerfectPoints(session.rawPath);
    const nextResult = drawPixelPoints(
      session.baseBuffer,
      cleanPoints,
      toolOptions.activeColor,
      toolOptions.symmetryMode,
      activeLayerAlphaLock,
    );

    session.draftBuffer = nextResult.buffer;
    session.lastPoint = point;
    session.changed = nextResult.changed;
    return true;
  }

  const nextResult = applyDrawingTool(
    session.draftBuffer,
    session.tool,
    point,
    toolOptions.activeColor,
    session.lastPoint ?? undefined,
    toolOptions.shapeFillMode,
    false,
    toolOptions.symmetryMode,
    toolOptions.brushSize,
    activeLayerAlphaLock,
    toolOptions.ditherMode,
    true,
    toolOptions.ditherPattern ?? 'bayer2x2',
  );

  session.draftBuffer = nextResult.buffer;
  session.lastPoint = point;
  if (nextResult.changed) {
    session.changed = true;
    return true;
  }
  return false;
}
