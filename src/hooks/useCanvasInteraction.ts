import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import {
  clientPointToGridPoint,
  clientPointToUnclampedGridPoint,
  renderLayerStackToCanvas,
} from '../engine/canvasRenderer';
import {
  applyDrawingTool,
  drawPixelPoints,
  filterPixelPerfectPoints,
  getBresenhamLinePoints,
  getShapePixels,
  isShapeTool,
} from '../engine/drawingTools';
import { getActiveLayer } from '../engine/layers';
import { getPixel } from '../engine/pixelBuffer';
import {
  commitSelectionToBuffer,
  createSelectionFromBounds,
  createWandSelection,
  getSelectionMaskPoints,
  getTranslatedSelectionPoints,
  isPointInSelection,
  liftSelectionPixels,
} from '../engine/selection';
import { shadeStrokeSegment } from '../engine/shading';
import { expandPointsWithSymmetry } from '../engine/symmetry';
import type {
  CanvasPreviewOverlay,
  CanvasSelectionOverlay,
  CanvasToolOptions,
  GridPoint,
  HexColor,
  LayerStack,
  PixelBuffer,
  PixelSelection,
  SelectionShape,
  ShadeMode,
  ShapeTool,
} from '../types';

type InteractionSession =
  | { kind: 'idle' }
  | { kind: 'sample' }
  | {
      kind: 'stroke';
      tool: 'pencil' | 'eraser';
      baseBuffer: PixelBuffer;
      draftBuffer: PixelBuffer;
      rawPath: GridPoint[];
      usePixelPerfect: boolean;
      lastPoint: GridPoint | null;
      changed: boolean;
    }
  | {
      kind: 'shade';
      mode: ShadeMode;
      draftBuffer: PixelBuffer;
      visitedIndices: Set<number>;
      lastPoint: GridPoint | null;
      changed: boolean;
    }
  | {
      kind: 'shape';
      tool: ShapeTool;
      start: GridPoint;
      end: GridPoint;
      shiftPressed: boolean;
    }
  | {
      kind: 'marquee';
      shape: SelectionShape;
      start: GridPoint;
      end: GridPoint;
      shiftPressed: boolean;
    }
  | {
      kind: 'move-selection';
      selection: PixelSelection;
      dragOrigin: GridPoint;
      startOffsetX: number;
      startOffsetY: number;
    };

const IDLE_SESSION: InteractionSession = { kind: 'idle' };
const SHAPE_PREVIEW_ALPHA = 0.72;

export interface UseCanvasInteractionParams {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  layerStack: LayerStack;
  compositedBuffer: PixelBuffer;
  toolOptions: CanvasToolOptions;
  selection: PixelSelection | null;
  pixelScale: number;
  zoom: number;
  onCommitActiveLayerBuffer: (nextBuffer: PixelBuffer) => void;
  onChangeSelection: (nextSelection: PixelSelection | null) => void;
  onCommitSelection: (selectionToCommit?: PixelSelection | null) => void;
  onPickColor: (color: HexColor) => void;
  onHoverPoint?: (point: GridPoint | null) => void;
}

export interface UseCanvasInteractionResult {
  hoverPoint: GridPoint | null;
  isActiveLayerEditable: boolean;
  handlePointerDown: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  handlePointerMove: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  handlePointerUp: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  handlePointerCancel: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  handlePointerLeave: () => void;
}

/**
 * Manages the interactive canvas pointer state machine (`idle`, `sample`, `stroke`,
 * `shape`, `marquee`, `move-selection`) and synchronizes live non-destructive
 * canvas rendering with the underlying `LayerStack`.
 */
export function useCanvasInteraction({
  canvasRef,
  layerStack,
  compositedBuffer,
  toolOptions,
  selection,
  pixelScale,
  zoom,
  onCommitActiveLayerBuffer,
  onChangeSelection,
  onCommitSelection,
  onPickColor,
  onHoverPoint,
}: UseCanvasInteractionParams): UseCanvasInteractionResult {
  const {
    activeTool,
    brushSize,
    pixelPerfect,
    ditherMode,
    shadeMode,
    shadeHueShift,
    shapeFillMode,
    selectionShape,
    symmetryMode,
    activeColor,
    showGrid,
    referenceOverlay,
  } = toolOptions;

  const sessionRef = useRef<InteractionSession>(IDLE_SESSION);
  const [hoverPoint, setHoverPoint] = useState<GridPoint | null>(null);

  const activeLayer = getActiveLayer(layerStack);
  const activeLayerBuffer = activeLayer.buffer;
  const activeLayerAlphaLock = activeLayer.alphaLock;
  const isActiveLayerEditable = activeLayer.visible;

  const drawStackToCanvas = useCallback(
    (
      activeLayerDraft: PixelBuffer | null = null,
      previewOverlay: CanvasPreviewOverlay | null = null,
      selectionOverlay: CanvasSelectionOverlay | null = null,
    ) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return;
      }
      renderLayerStackToCanvas(
        ctx,
        layerStack,
        {
          pixelScale,
          zoom,
          showGrid,
          symmetryMode,
          referenceOverlay,
          previewOverlay,
          selectionOverlay,
        },
        activeLayerDraft,
      );
    },
    [canvasRef, layerStack, pixelScale, zoom, showGrid, symmetryMode, referenceOverlay],
  );

  const renderShapeSession = useCallback(
    (session: Extract<InteractionSession, { kind: 'shape' }>) => {
      const basePreviewPoints = getShapePixels(
        session.tool,
        session.start,
        session.end,
        shapeFillMode,
        session.shiftPressed,
      );
      const rawPreviewPoints = expandPointsWithSymmetry(
        basePreviewPoints,
        layerStack,
        symmetryMode,
      );
      const previewPoints = activeLayerAlphaLock
        ? rawPreviewPoints.filter(
            (point) => getPixel(activeLayerBuffer, point.x, point.y) !== null,
          )
        : rawPreviewPoints;

      drawStackToCanvas(null, {
        points: previewPoints,
        color: activeColor,
        alpha: SHAPE_PREVIEW_ALPHA,
      });
    },
    [
      shapeFillMode,
      layerStack,
      symmetryMode,
      activeLayerAlphaLock,
      activeLayerBuffer,
      activeColor,
      drawStackToCanvas,
    ],
  );

  const renderMarqueeSession = useCallback(
    (session: Extract<InteractionSession, { kind: 'marquee' }>) => {
      const maskPoints = getSelectionMaskPoints(
        session.shape,
        session.start,
        session.end,
        layerStack,
        session.shiftPressed,
      );
      drawStackToCanvas(null, null, { points: maskPoints });
    },
    [layerStack, drawStackToCanvas],
  );

  const renderSelectionState = useCallback(
    (targetSelection: PixelSelection | null) => {
      if (!targetSelection) {
        drawStackToCanvas(null, null, null);
        return;
      }
      drawStackToCanvas(targetSelection.baseLayerBuffer, null, {
        points: getTranslatedSelectionPoints(targetSelection),
        floatingPixels: targetSelection.floatingPixels,
      });
    },
    [drawStackToCanvas],
  );

  // Cancel any stale session if the active layer or canvas dimensions change externally.
  useEffect(() => {
    sessionRef.current = IDLE_SESSION;
  }, [layerStack.activeLayerId, layerStack.width, layerStack.height]);

  // Re-render whenever layer stack, selection, zoom, pixelScale, or grid visibility changes.
  useEffect(() => {
    const session = sessionRef.current;
    if (session.kind === 'shape') {
      renderShapeSession(session);
      return;
    }
    if (session.kind === 'marquee') {
      renderMarqueeSession(session);
      return;
    }
    if (session.kind === 'move-selection') {
      renderSelectionState(session.selection);
      return;
    }
    if (session.kind === 'stroke' || session.kind === 'shade') {
      drawStackToCanvas(session.draftBuffer, null, null);
      return;
    }
    renderSelectionState(selection);
  }, [
    selection,
    drawStackToCanvas,
    renderShapeSession,
    renderMarqueeSession,
    renderSelectionState,
  ]);

  // Live Shift toggling snaps/unsnaps aspect ratio during shape and marquee drags.
  useEffect(() => {
    const handleShiftChange = (event: KeyboardEvent): void => {
      const session = sessionRef.current;
      if (event.key !== 'Shift') {
        return;
      }
      const nextShift = event.type === 'keydown';

      if (session.kind === 'shape' && session.shiftPressed !== nextShift) {
        session.shiftPressed = nextShift;
        renderShapeSession(session);
      } else if (session.kind === 'marquee' && session.shiftPressed !== nextShift) {
        session.shiftPressed = nextShift;
        renderMarqueeSession(session);
      }
    };

    window.addEventListener('keydown', handleShiftChange);
    window.addEventListener('keyup', handleShiftChange);
    return () => {
      window.removeEventListener('keydown', handleShiftChange);
      window.removeEventListener('keyup', handleShiftChange);
    };
  }, [renderShapeSession, renderMarqueeSession]);

  const updateHover = useCallback(
    (point: GridPoint | null) => {
      setHoverPoint((prev) => {
        if (prev?.x === point?.x && prev?.y === point?.y) {
          return prev;
        }
        return point;
      });
      onHoverPoint?.(point);
    },
    [onHoverPoint],
  );

  const finalizeInteraction = useCallback(
    (cancel: boolean = false) => {
      const session = sessionRef.current;
      sessionRef.current = IDLE_SESSION;

      switch (session.kind) {
        case 'idle':
        case 'sample':
          return;
        case 'shape': {
          if (!cancel) {
            const finalPoints = getShapePixels(
              session.tool,
              session.start,
              session.end,
              shapeFillMode,
              session.shiftPressed,
            );
            const result = drawPixelPoints(
              activeLayerBuffer,
              finalPoints,
              activeColor,
              symmetryMode,
              activeLayerAlphaLock,
            );
            if (result.changed) {
              drawStackToCanvas(result.buffer, null, null);
              onCommitActiveLayerBuffer(result.buffer);
              return;
            }
          }
          drawStackToCanvas(null, null, null);
          return;
        }
        case 'marquee': {
          if (cancel) {
            renderSelectionState(null);
            onChangeSelection(null);
            return;
          }
          const nextSelection = createSelectionFromBounds(
            session.shape,
            session.start,
            session.end,
            layerStack,
            session.shiftPressed,
          );
          renderSelectionState(nextSelection);
          onChangeSelection(nextSelection);
          return;
        }
        case 'move-selection': {
          if (cancel) {
            renderSelectionState(selection);
            return;
          }
          renderSelectionState(session.selection);
          onChangeSelection(session.selection);
          return;
        }
        case 'stroke':
        case 'shade': {
          if (session.changed) {
            onCommitActiveLayerBuffer(session.draftBuffer);
          }
          return;
        }
      }
    },
    [
      shapeFillMode,
      symmetryMode,
      activeLayerBuffer,
      activeLayerAlphaLock,
      activeColor,
      layerStack,
      selection,
      drawStackToCanvas,
      renderSelectionState,
      onCommitActiveLayerBuffer,
      onChangeSelection,
    ],
  );

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (event.button !== 0) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);

    const point = clientPointToGridPoint(
      canvas,
      layerStack,
      event.clientX,
      event.clientY,
    );
    updateHover(point);

    if (!point) {
      return;
    }

    if (activeTool === 'eyedropper') {
      sessionRef.current = { kind: 'sample' };
      const result = applyDrawingTool(
        compositedBuffer,
        'eyedropper',
        point,
        activeColor,
      );
      if (result.pickedColor) {
        onPickColor(result.pickedColor);
      }
      return;
    }

    if (!isActiveLayerEditable) {
      return;
    }

    if (activeTool === 'select') {
      if (selection && isPointInSelection(selection, point)) {
        const lifted = liftSelectionPixels(
          activeLayerBuffer,
          selection,
          event.altKey,
        );
        sessionRef.current = {
          kind: 'move-selection',
          selection: lifted,
          dragOrigin: point,
          startOffsetX: lifted.offsetX,
          startOffsetY: lifted.offsetY,
        };
        renderSelectionState(lifted);
        return;
      }

      if (selection) {
        onCommitSelection(selection);
      }

      if (selectionShape === 'wand') {
        const wandSourceBuffer =
          selection && selection.floatingPixels !== null
            ? commitSelectionToBuffer(activeLayerBuffer, selection).buffer
            : activeLayerBuffer;
        const wandSelection = createWandSelection(
          wandSourceBuffer,
          point,
          event.shiftKey,
        );
        renderSelectionState(wandSelection);
        onChangeSelection(wandSelection);
        return;
      }

      const marqueeSession: Extract<InteractionSession, { kind: 'marquee' }> = {
        kind: 'marquee',
        shape: selectionShape,
        start: point,
        end: point,
        shiftPressed: event.shiftKey,
      };
      sessionRef.current = marqueeSession;
      renderMarqueeSession(marqueeSession);
      return;
    }

    if (activeTool === 'fill') {
      const result = applyDrawingTool(
        activeLayerBuffer,
        'fill',
        point,
        activeColor,
        undefined,
        shapeFillMode,
        false,
        symmetryMode,
        brushSize,
        activeLayerAlphaLock,
      );
      if (result.changed) {
        drawStackToCanvas(result.buffer, null, null);
        onCommitActiveLayerBuffer(result.buffer);
      }
      return;
    }

    if (isShapeTool(activeTool)) {
      const nextSession: Extract<InteractionSession, { kind: 'shape' }> = {
        kind: 'shape',
        tool: activeTool,
        start: point,
        end: point,
        shiftPressed: event.shiftKey,
      };
      sessionRef.current = nextSession;
      renderShapeSession(nextSession);
      return;
    }

    if (activeTool === 'shade') {
      const effectiveMode: ShadeMode = event.altKey
        ? shadeMode === 'darken'
          ? 'lighten'
          : 'darken'
        : shadeMode;
      const visitedIndices = new Set<number>();
      const initialShade = shadeStrokeSegment(
        activeLayerBuffer,
        point,
        point,
        { mode: effectiveMode, hueShift: shadeHueShift },
        visitedIndices,
        symmetryMode,
        brushSize,
        ditherMode,
      );
      sessionRef.current = {
        kind: 'shade',
        mode: effectiveMode,
        draftBuffer: initialShade.buffer,
        visitedIndices,
        lastPoint: point,
        changed: initialShade.changed,
      };
      if (initialShade.changed) {
        drawStackToCanvas(initialShade.buffer, null, null);
      }
      return;
    }

    const usePixelPerfect =
      activeTool === 'pencil' && pixelPerfect && brushSize === 1 && !ditherMode;
    const initialResult = applyDrawingTool(
      activeLayerBuffer,
      activeTool,
      point,
      activeColor,
      undefined,
      shapeFillMode,
      false,
      symmetryMode,
      brushSize,
      activeLayerAlphaLock,
      ditherMode,
    );
    sessionRef.current = {
      kind: 'stroke',
      tool: activeTool,
      baseBuffer: activeLayerBuffer,
      draftBuffer: initialResult.buffer,
      rawPath: [point],
      usePixelPerfect,
      lastPoint: point,
      changed: initialResult.changed,
    };

    if (initialResult.changed) {
      drawStackToCanvas(initialResult.buffer, null, null);
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const session = sessionRef.current;

    if (session.kind === 'shape' || session.kind === 'marquee') {
      const clampedPoint = clientPointToGridPoint(
        canvas,
        layerStack,
        event.clientX,
        event.clientY,
        true,
      );
      updateHover(clampedPoint);
      if (!clampedPoint) {
        return;
      }

      const pointChanged =
        session.end.x !== clampedPoint.x || session.end.y !== clampedPoint.y;
      const shiftChanged = session.shiftPressed !== event.shiftKey;
      if (pointChanged || shiftChanged) {
        session.end = clampedPoint;
        session.shiftPressed = event.shiftKey;
        if (session.kind === 'shape') {
          renderShapeSession(session);
        } else {
          renderMarqueeSession(session);
        }
      }
      return;
    }

    if (session.kind === 'move-selection') {
      const rawPoint = clientPointToUnclampedGridPoint(
        canvas,
        layerStack,
        event.clientX,
        event.clientY,
      );
      if (!rawPoint) {
        return;
      }

      const clampedHover = clientPointToGridPoint(
        canvas,
        layerStack,
        event.clientX,
        event.clientY,
      );
      updateHover(clampedHover);

      const nextOffsetX = session.startOffsetX + (rawPoint.x - session.dragOrigin.x);
      const nextOffsetY = session.startOffsetY + (rawPoint.y - session.dragOrigin.y);
      if (
        nextOffsetX !== session.selection.offsetX ||
        nextOffsetY !== session.selection.offsetY
      ) {
        session.selection = {
          ...session.selection,
          offsetX: nextOffsetX,
          offsetY: nextOffsetY,
        };
        renderSelectionState(session.selection);
      }
      return;
    }

    const point = clientPointToGridPoint(
      canvas,
      layerStack,
      event.clientX,
      event.clientY,
    );
    updateHover(point);

    if (session.kind === 'sample') {
      if (point) {
        const sample = applyDrawingTool(
          compositedBuffer,
          'eyedropper',
          point,
          activeColor,
        );
        if (sample.pickedColor) {
          onPickColor(sample.pickedColor);
        }
      }
      return;
    }

    if (session.kind === 'shade') {
      if (!point) {
        session.lastPoint = null;
        return;
      }
      if (
        session.lastPoint &&
        session.lastPoint.x === point.x &&
        session.lastPoint.y === point.y
      ) {
        return;
      }
      const nextShade = shadeStrokeSegment(
        session.draftBuffer,
        session.lastPoint ?? point,
        point,
        { mode: session.mode, hueShift: shadeHueShift },
        session.visitedIndices,
        symmetryMode,
        brushSize,
        ditherMode,
      );
      session.draftBuffer = nextShade.buffer;
      session.lastPoint = point;
      if (nextShade.changed) {
        session.changed = true;
        drawStackToCanvas(nextShade.buffer, null, null);
      }
      return;
    }

    if (session.kind !== 'stroke') {
      return;
    }

    if (!point) {
      session.lastPoint = null;
      return;
    }

    if (
      session.lastPoint &&
      session.lastPoint.x === point.x &&
      session.lastPoint.y === point.y
    ) {
      return;
    }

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
        activeColor,
        symmetryMode,
        activeLayerAlphaLock,
      );

      session.draftBuffer = nextResult.buffer;
      session.lastPoint = point;
      session.changed = nextResult.changed;
      drawStackToCanvas(nextResult.buffer, null, null);
      return;
    }

    const nextResult = applyDrawingTool(
      session.draftBuffer,
      session.tool,
      point,
      activeColor,
      session.lastPoint ?? undefined,
      shapeFillMode,
      false,
      symmetryMode,
      brushSize,
      activeLayerAlphaLock,
      ditherMode,
    );

    session.draftBuffer = nextResult.buffer;
    session.lastPoint = point;

    if (nextResult.changed) {
      session.changed = true;
      drawStackToCanvas(nextResult.buffer, null, null);
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    const session = sessionRef.current;
    if (session.kind === 'shape' || session.kind === 'marquee') {
      session.shiftPressed = event.shiftKey;
    }
    finalizeInteraction(false);
  };

  const handlePointerCancel = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    finalizeInteraction(true);
  };

  const handlePointerLeave = (): void => {
    if (sessionRef.current.kind === 'idle') {
      updateHover(null);
    }
  };

  return {
    hoverPoint,
    isActiveLayerEditable,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    handlePointerLeave,
  };
}
