import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import {
  clientPointToFloatGridPoint,
  clientPointToGridPoint,
  clientPointToUnclampedGridPoint,
} from '../engine/canvasRenderer';
import { applyDrawingTool, isShapeTool } from '../engine/drawingTools';
import { getActiveLayer } from '../engine/layers';
import { isPointInSelection } from '../engine/selection';
import type {
  CanvasToolOptions,
  GridPoint,
  HexColor,
  LayerStack,
  PixelBuffer,
  PixelSelection,
  SelectionHandleId,
} from '../types';
import {
  IDLE_SESSION,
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
  commitShapeSessionBuffer,
  resolveWandSelection,
  startGradientSession,
  startLassoSession,
  startMarqueeSession,
  startMoveSelectionSession,
  startRotateSelectionSession,
  startScaleSelectionSession,
  startShadeSession,
  startStrokeSession,
} from './canvasInteractionSessions';
import type { InteractionSession, ShapeSession } from './canvasInteractionSessions';
import { useCanvasSurfaceRenderer } from './useCanvasSurfaceRenderer';

export interface UseCanvasInteractionParams {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  layerStack: LayerStack;
  compositedBuffer: PixelBuffer;
  toolOptions: CanvasToolOptions;
  selection: PixelSelection | null;
  pixelScale: number;
  zoom: number;
  suppressHoverPreview?: boolean;
  onCommitActiveLayerBuffer: (nextBuffer: PixelBuffer) => void;
  onChangeSelection: (nextSelection: PixelSelection | null) => void;
  onCommitSelection: (selectionToCommit?: PixelSelection | null) => void;
  onPickColor: (color: HexColor) => void;
  onHoverPoint?: (point: GridPoint | null) => void;
}

export interface UseCanvasInteractionResult {
  hoverPoint: GridPoint | null;
  hasCanvasHoverOverlay: boolean;
  isActiveLayerEditable: boolean;
  isRightClickSampling: boolean;
  isSelectionInteractionActive: boolean;
  transformHudText: string | null;
  liveTransformSelection: PixelSelection | null;
  cancelActiveInteraction: () => void;
  handlePointerDown: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  handlePointerMove: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  handlePointerUp: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  handlePointerCancel: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  handlePointerLeave: () => void;
  handleTransformHandlePointerDown: (
    handle: SelectionHandleId,
    event: ReactPointerEvent<HTMLElement>,
  ) => void;
  handleTransformHandlePointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  handleTransformHandlePointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  handleTransformHandlePointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
}

/**
 * Manages the interactive canvas pointer state machine (`idle`, `sample`, `stroke`,
 * `shade`, `shape`, `marquee`, `move-selection`) and synchronizes live non-destructive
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
  suppressHoverPreview = false,
  onCommitActiveLayerBuffer,
  onChangeSelection,
  onCommitSelection,
  onPickColor,
  onHoverPoint,
}: UseCanvasInteractionParams): UseCanvasInteractionResult {
  const {
    activeTool,
    brushSize,
    shapeFillMode,
    selectionShape,
    symmetryMode,
    activeColor,
  } = toolOptions;

  const sessionRef = useRef<InteractionSession>(IDLE_SESSION);
  const lastStrokeAnchorRef = useRef<{
    tool: 'pencil' | 'eraser' | 'shade';
    point: GridPoint;
  } | null>(null);
  const [hoverPoint, setHoverPoint] = useState<GridPoint | null>(null);
  const [isRightClickSampling, setIsRightClickSampling] = useState<boolean>(false);
  const [isSelectionInteractionActive, setIsSelectionInteractionActive] =
    useState<boolean>(false);
  const [transformHudText, setTransformHudText] = useState<string | null>(null);
  const [liveTransformSelection, setLiveTransformSelection] =
    useState<PixelSelection | null>(null);

  const activeLayer = getActiveLayer(layerStack);
  const activeLayerBuffer = activeLayer.buffer;
  const activeLayerAlphaLock = activeLayer.alphaLock;
  const isActiveLayerEditable = activeLayer.visible;

  // Cancel any stale session before surface rendering if active layer or canvas dimensions change externally.
  useEffect(() => {
    sessionRef.current = IDLE_SESSION;
    lastStrokeAnchorRef.current = null;
    setIsRightClickSampling(false);
    setIsSelectionInteractionActive(false);
    setTransformHudText(null);
    setLiveTransformSelection(null);
  }, [layerStack.activeLayerId, layerStack.width, layerStack.height]);

  const {
    hasCanvasHoverOverlay,
    drawStackToCanvas,
    renderShapeSession,
    renderMarqueeSession,
    renderLassoSession,
    renderSelectionState,
  } = useCanvasSurfaceRenderer({
    canvasRef,
    sessionRef,
    layerStack,
    activeLayerBuffer,
    activeLayerAlphaLock,
    isActiveLayerEditable,
    isRightClickSampling,
    suppressHoverPreview,
    hoverPoint,
    toolOptions,
    selection,
    pixelScale,
    zoom,
  });

  // Live Shift/Alt toggling snaps/unsnaps aspect ratio, 15-deg rotation, or center scaling during drags.
  useEffect(() => {
    const handleModifierChange = (event: KeyboardEvent): void => {
      const session = sessionRef.current;
      const isShift = event.key === 'Shift';
      const isAlt = event.key === 'Alt';
      if (!isShift && !isAlt) {
        return;
      }
      const pressed = event.type === 'keydown';

      if (isShift && session.kind === 'shape' && session.shiftPressed !== pressed) {
        session.shiftPressed = pressed;
        renderShapeSession(session);
      } else if (isShift && session.kind === 'marquee' && session.shiftPressed !== pressed) {
        session.shiftPressed = pressed;
        renderMarqueeSession(session);
      } else if (isShift && session.kind === 'gradient' && session.shiftPressed !== pressed) {
        if (
          advanceGradientSession(
            session,
            session.end,
            pressed,
            activeLayerAlphaLock,
            toolOptions,
          )
        ) {
          drawStackToCanvas(session.draftBuffer, null, null);
        }
      } else if (session.kind === 'scale-selection') {
        const nextShift = isShift ? pressed : session.shiftPressed;
        const nextAlt = isAlt ? pressed : session.altPressed;
        if (
          advanceScaleSelectionSession(
            session,
            session.lastPointer,
            nextShift,
            nextAlt,
          )
        ) {
          renderSelectionState(session.selection);
          setLiveTransformSelection(session.selection);
          setTransformHudText(session.hudText);
        }
      } else if (isShift && session.kind === 'rotate-selection') {
        if (advanceRotateSelectionSession(session, session.lastPointer, pressed)) {
          renderSelectionState(session.selection);
          setLiveTransformSelection(session.selection);
          setTransformHudText(session.hudText);
        }
      }
    };

    window.addEventListener('keydown', handleModifierChange);
    window.addEventListener('keyup', handleModifierChange);
    return () => {
      window.removeEventListener('keydown', handleModifierChange);
      window.removeEventListener('keyup', handleModifierChange);
    };
  }, [
    renderShapeSession,
    renderMarqueeSession,
    renderSelectionState,
    drawStackToCanvas,
    activeLayerAlphaLock,
    toolOptions,
  ]);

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
      setIsRightClickSampling(false);
      setIsSelectionInteractionActive(false);
      setTransformHudText(null);
      setLiveTransformSelection(null);

      switch (session.kind) {
        case 'idle':
        case 'sample':
          return;
        case 'shape': {
          if (!cancel) {
            const result = commitShapeSessionBuffer(
              session,
              activeLayerBuffer,
              activeLayerAlphaLock,
              toolOptions,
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
            renderSelectionState(session.existingSelection);
            onChangeSelection(session.existingSelection);
            return;
          }
          const nextSelection = commitMarqueeSession(session, layerStack);
          renderSelectionState(nextSelection);
          onChangeSelection(nextSelection);
          return;
        }
        case 'lasso': {
          if (cancel) {
            renderSelectionState(session.existingSelection);
            onChangeSelection(session.existingSelection);
            return;
          }
          const nextSelection = commitLassoSession(session, layerStack);
          renderSelectionState(nextSelection);
          onChangeSelection(nextSelection);
          return;
        }
        case 'move-selection':
        case 'scale-selection':
        case 'rotate-selection': {
          if (cancel) {
            renderSelectionState(selection);
            return;
          }
          renderSelectionState(session.selection);
          onChangeSelection(session.selection);
          return;
        }
        case 'gradient': {
          if (cancel) {
            drawStackToCanvas(null, null, null);
            return;
          }
          if (session.changed) {
            drawStackToCanvas(session.draftBuffer, null, null);
            onCommitActiveLayerBuffer(session.draftBuffer);
            return;
          }
          drawStackToCanvas(null, null, null);
          return;
        }
        case 'stroke':
        case 'shade': {
          if (cancel) {
            renderSelectionState(selection);
            return;
          }
          if (session.lastPoint) {
            lastStrokeAnchorRef.current = {
              tool: session.kind === 'shade' ? 'shade' : session.tool,
              point: session.lastPoint,
            };
          }
          if (session.changed) {
            onCommitActiveLayerBuffer(session.draftBuffer);
          }
          return;
        }
      }
    },
    [
      activeLayerBuffer,
      activeLayerAlphaLock,
      toolOptions,
      layerStack,
      selection,
      drawStackToCanvas,
      renderSelectionState,
      onCommitActiveLayerBuffer,
      onChangeSelection,
    ],
  );

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const isRightButton = event.button === 2;
    if (event.button !== 0 && !isRightButton) {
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

    if (isRightButton || activeTool === 'eyedropper') {
      sessionRef.current = { kind: 'sample' };
      if (isRightButton) {
        setIsRightClickSampling(true);
      }
      const result = applyDrawingTool(compositedBuffer, 'eyedropper', point, activeColor);
      if (result.pickedColor) {
        onPickColor(result.pickedColor);
      }
      return;
    }

    if (!isActiveLayerEditable) {
      return;
    }

    if (activeTool === 'select') {
      const isInsideExisting = Boolean(
        selection && isPointInSelection(selection, point),
      );
      const toolbarCombineMode = toolOptions.selectionCombineMode ?? 'replace';
      let effectiveCombineMode = toolbarCombineMode;
      let startedAddViaShift = false;

      if (effectiveCombineMode === 'replace' && selection) {
        if (selectionShape !== 'wand' && event.shiftKey && !event.altKey) {
          effectiveCombineMode = 'add';
          startedAddViaShift = true;
        } else if (!isInsideExisting && event.altKey && !event.shiftKey) {
          effectiveCombineMode = 'subtract';
        }
      }

      if (effectiveCombineMode === 'replace' && isInsideExisting && selection) {
        const moveSession = startMoveSelectionSession(
          activeLayerBuffer,
          selection,
          point,
          event.altKey,
        );
        sessionRef.current = moveSession;
        setIsSelectionInteractionActive(true);
        renderSelectionState(moveSession.selection);
        return;
      }

      if (selection && (effectiveCombineMode === 'replace' || selection.floatingPixels !== null)) {
        onCommitSelection(selection);
      }

      const baseSelectionForCombine: PixelSelection | null =
        effectiveCombineMode === 'replace' || !selection
          ? null
          : {
              ...selection,
              floatingPixels: null,
              baseLayerBuffer: null,
              transform: null,
            };

      if (selectionShape === 'wand') {
        const wandSelection = resolveWandSelection(
          activeLayerBuffer,
          selection,
          point,
          event.shiftKey,
          toolOptions.contiguous ?? true,
          effectiveCombineMode,
        );
        renderSelectionState(wandSelection);
        onChangeSelection(wandSelection);
        return;
      }

      if (selectionShape === 'lasso') {
        const lassoSession = startLassoSession(
          point,
          effectiveCombineMode,
          baseSelectionForCombine,
        );
        sessionRef.current = lassoSession;
        setIsSelectionInteractionActive(true);
        renderLassoSession(lassoSession);
        return;
      }

      const marqueeSession = startMarqueeSession(
        selectionShape,
        point,
        startedAddViaShift ? false : event.shiftKey,
        effectiveCombineMode,
        baseSelectionForCombine,
      );
      sessionRef.current = marqueeSession;
      setIsSelectionInteractionActive(true);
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
        false,
        toolOptions.contiguous ?? true,
      );
      if (result.changed) {
        drawStackToCanvas(result.buffer, null, null);
        onCommitActiveLayerBuffer(result.buffer);
      }
      return;
    }

    if (activeTool === 'gradient') {
      const gradientSession = startGradientSession(
        activeLayerBuffer,
        activeLayerAlphaLock,
        point,
        event.shiftKey,
        toolOptions,
      );
      sessionRef.current = gradientSession;
      if (gradientSession.changed) {
        drawStackToCanvas(gradientSession.draftBuffer, null, null);
      }
      return;
    }

    if (isShapeTool(activeTool)) {
      const nextSession: ShapeSession = {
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
      const connectFrom =
        event.shiftKey && lastStrokeAnchorRef.current?.tool === 'shade'
          ? lastStrokeAnchorRef.current.point
          : undefined;
      const shadeSession = startShadeSession(
        activeLayerBuffer,
        point,
        event.altKey,
        toolOptions,
        connectFrom,
      );
      sessionRef.current = shadeSession;
      if (shadeSession.changed) {
        drawStackToCanvas(shadeSession.draftBuffer, null, null);
      }
      return;
    }

    const connectFrom =
      event.shiftKey && lastStrokeAnchorRef.current?.tool === activeTool
        ? lastStrokeAnchorRef.current.point
        : undefined;
    const strokeSession = startStrokeSession(
      activeLayerBuffer,
      activeLayerAlphaLock,
      activeTool,
      point,
      toolOptions,
      connectFrom,
    );
    sessionRef.current = strokeSession;
    if (strokeSession.changed) {
      drawStackToCanvas(strokeSession.draftBuffer, null, null);
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const session = sessionRef.current;

    if (session.kind === 'gradient') {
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
      if (
        advanceGradientSession(
          session,
          clampedPoint,
          event.shiftKey,
          activeLayerAlphaLock,
          toolOptions,
        )
      ) {
        drawStackToCanvas(session.draftBuffer, null, null);
      }
      return;
    }

    if (session.kind === 'lasso') {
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
      if (advanceLassoSession(session, clampedPoint)) {
        renderLassoSession(session);
      }
      return;
    }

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

      const effectiveShift =
        session.kind === 'marquee' &&
        session.combineMode === 'add' &&
        (toolOptions.selectionCombineMode ?? 'replace') === 'replace'
          ? false
          : event.shiftKey;

      if (advanceDragBoundsSession(session, clampedPoint, effectiveShift)) {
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

      updateHover(
        clientPointToGridPoint(canvas, layerStack, event.clientX, event.clientY),
      );

      if (advanceMoveSelectionSession(session, rawPoint)) {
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
        const sample = applyDrawingTool(compositedBuffer, 'eyedropper', point, activeColor);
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
      if (advanceShadeSession(session, point, toolOptions)) {
        drawStackToCanvas(session.draftBuffer, null, null);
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

    if (advanceStrokeSession(session, point, activeLayerAlphaLock, toolOptions)) {
      drawStackToCanvas(session.draftBuffer, null, null);
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    const session = sessionRef.current;
    if (session.kind === 'shape') {
      session.shiftPressed = event.shiftKey;
    } else if (session.kind === 'marquee') {
      session.shiftPressed =
        session.combineMode === 'add' &&
        (toolOptions.selectionCombineMode ?? 'replace') === 'replace'
          ? false
          : event.shiftKey;
    } else if (session.kind === 'gradient' && session.shiftPressed !== event.shiftKey) {
      advanceGradientSession(
        session,
        session.end,
        event.shiftKey,
        activeLayerAlphaLock,
        toolOptions,
      );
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

  const cancelActiveInteraction = useCallback(() => {
    finalizeInteraction(true);
  }, [finalizeInteraction]);

  const handleTransformHandlePointerDown = (
    handle: SelectionHandleId,
    event: ReactPointerEvent<HTMLElement>,
  ): void => {
    if (event.button !== 0 || !isActiveLayerEditable || !selection) {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);

    const floatPoint = clientPointToFloatGridPoint(
      canvas,
      layerStack,
      event.clientX,
      event.clientY,
    );
    if (!floatPoint) {
      return;
    }

    const algorithm = toolOptions.transformAlgorithm ?? 'rotsprite';
    if (handle === 'rotate') {
      const rotateSession = startRotateSelectionSession(
        activeLayerBuffer,
        selection,
        floatPoint,
        algorithm,
        event.shiftKey,
      );
      if (!rotateSession) {
        return;
      }
      sessionRef.current = rotateSession;
      setIsSelectionInteractionActive(true);
      setLiveTransformSelection(rotateSession.selection);
      setTransformHudText(rotateSession.hudText);
      renderSelectionState(rotateSession.selection);
      return;
    }

    const scaleSession = startScaleSelectionSession(
      activeLayerBuffer,
      selection,
      handle,
      floatPoint,
      algorithm,
      event.shiftKey,
      event.altKey,
    );
    if (!scaleSession) {
      return;
    }
    sessionRef.current = scaleSession;
    setIsSelectionInteractionActive(true);
    setLiveTransformSelection(scaleSession.selection);
    setTransformHudText(scaleSession.hudText);
    renderSelectionState(scaleSession.selection);
  };

  const handleTransformHandlePointerMove = (
    event: ReactPointerEvent<HTMLElement>,
  ): void => {
    const session = sessionRef.current;
    if (session.kind !== 'scale-selection' && session.kind !== 'rotate-selection') {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const floatPoint = clientPointToFloatGridPoint(
      canvas,
      layerStack,
      event.clientX,
      event.clientY,
    );
    if (!floatPoint) {
      return;
    }

    updateHover(
      clientPointToGridPoint(canvas, layerStack, event.clientX, event.clientY),
    );

    if (session.kind === 'scale-selection') {
      if (
        advanceScaleSelectionSession(
          session,
          floatPoint,
          event.shiftKey,
          event.altKey,
        )
      ) {
        renderSelectionState(session.selection);
        setLiveTransformSelection(session.selection);
        setTransformHudText(session.hudText);
      }
      return;
    }

    if (advanceRotateSelectionSession(session, floatPoint, event.shiftKey)) {
      renderSelectionState(session.selection);
      setLiveTransformSelection(session.selection);
      setTransformHudText(session.hudText);
    }
  };

  const handleTransformHandlePointerUp = (
    event: ReactPointerEvent<HTMLElement>,
  ): void => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    finalizeInteraction(false);
  };

  const handleTransformHandlePointerCancel = (
    event: ReactPointerEvent<HTMLElement>,
  ): void => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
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
    hasCanvasHoverOverlay,
    isActiveLayerEditable,
    isRightClickSampling,
    isSelectionInteractionActive,
    transformHudText,
    liveTransformSelection,
    cancelActiveInteraction,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    handlePointerLeave,
    handleTransformHandlePointerDown,
    handleTransformHandlePointerMove,
    handleTransformHandlePointerUp,
    handleTransformHandlePointerCancel,
  };
}
