import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import {
  buildHoverFootprintOverlay,
  clientPointToGridPoint,
  clientPointToUnclampedGridPoint,
  renderLayerStackToCanvas,
} from '../engine/canvasRenderer';
import { applyDrawingTool, isShapeTool } from '../engine/drawingTools';
import { getActiveLayer } from '../engine/layers';
import {
  getSelectionMaskPoints,
  getTranslatedSelectionPoints,
  isPointInSelection,
} from '../engine/selection';
import type {
  CanvasHoverOverlay,
  CanvasPreviewOverlay,
  CanvasSelectionOverlay,
  CanvasToolOptions,
  GridPoint,
  HexColor,
  LayerStack,
  PixelBuffer,
  PixelSelection,
} from '../types';
import {
  IDLE_SESSION,
  advanceDragBoundsSession,
  advanceMoveSelectionSession,
  advanceShadeSession,
  advanceStrokeSession,
  buildShapePreviewOverlay,
  commitMarqueeSession,
  commitShapeSessionBuffer,
  resolveWandSelection,
  startMarqueeSession,
  startMoveSelectionSession,
  startShadeSession,
  startStrokeSession,
} from './canvasInteractionSessions';
import type {
  InteractionSession,
  MarqueeSession,
  ShapeSession,
} from './canvasInteractionSessions';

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
  cancelActiveInteraction: () => void;
  handlePointerDown: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  handlePointerMove: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  handlePointerUp: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  handlePointerCancel: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  handlePointerLeave: () => void;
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
    showGrid,
    majorGridInterval,
    referenceOverlay,
    onionSkinOverlay,
  } = toolOptions;

  const sessionRef = useRef<InteractionSession>(IDLE_SESSION);
  const lastStrokeAnchorRef = useRef<{
    tool: 'pencil' | 'eraser' | 'shade';
    point: GridPoint;
  } | null>(null);
  const [hoverPoint, setHoverPoint] = useState<GridPoint | null>(null);
  const [isRightClickSampling, setIsRightClickSampling] = useState<boolean>(false);

  const activeLayer = getActiveLayer(layerStack);
  const activeLayerBuffer = activeLayer.buffer;
  const activeLayerAlphaLock = activeLayer.alphaLock;
  const isActiveLayerEditable = activeLayer.visible;

  const drawStackToCanvas = useCallback(
    (
      activeLayerDraft: PixelBuffer | null = null,
      previewOverlay: CanvasPreviewOverlay | null = null,
      selectionOverlay: CanvasSelectionOverlay | null = null,
      hoverOverlay: CanvasHoverOverlay | null = null,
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
          majorGridInterval,
          symmetryMode,
          referenceOverlay,
          onionSkinOverlay,
          previewOverlay,
          selectionOverlay,
          hoverOverlay,
        },
        activeLayerDraft,
      );
    },
    [
      canvasRef,
      layerStack,
      pixelScale,
      zoom,
      showGrid,
      majorGridInterval,
      symmetryMode,
      referenceOverlay,
      onionSkinOverlay,
    ],
  );

  const renderShapeSession = useCallback(
    (session: ShapeSession) => {
      const overlay = buildShapePreviewOverlay(
        session,
        layerStack,
        activeLayerBuffer,
        activeLayerAlphaLock,
        toolOptions,
      );
      drawStackToCanvas(null, overlay);
    },
    [layerStack, activeLayerBuffer, activeLayerAlphaLock, toolOptions, drawStackToCanvas],
  );

  const renderMarqueeSession = useCallback(
    (session: MarqueeSession) => {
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

  const activeHoverOverlay = useMemo<CanvasHoverOverlay | null>(
    () =>
      isActiveLayerEditable && !isRightClickSampling && !suppressHoverPreview
        ? buildHoverFootprintOverlay(
            hoverPoint,
            activeLayerBuffer,
            activeLayerAlphaLock,
            toolOptions,
          )
        : null,
    [
      isActiveLayerEditable,
      isRightClickSampling,
      suppressHoverPreview,
      hoverPoint,
      activeLayerBuffer,
      activeLayerAlphaLock,
      toolOptions,
    ],
  );

  const renderSelectionState = useCallback(
    (
      targetSelection: PixelSelection | null,
      hoverOverlay: CanvasHoverOverlay | null = null,
    ) => {
      if (!targetSelection) {
        drawStackToCanvas(null, null, null, hoverOverlay);
        return;
      }
      drawStackToCanvas(
        targetSelection.baseLayerBuffer,
        null,
        {
          points: getTranslatedSelectionPoints(targetSelection),
          floatingPixels: targetSelection.floatingPixels,
        },
        hoverOverlay,
      );
    },
    [drawStackToCanvas],
  );

  // Cancel any stale session if the active layer or canvas dimensions change externally.
  useEffect(() => {
    sessionRef.current = IDLE_SESSION;
    lastStrokeAnchorRef.current = null;
    setIsRightClickSampling(false);
  }, [layerStack.activeLayerId, layerStack.width, layerStack.height]);

  // Re-render whenever layer stack, selection, hover footprint, zoom, pixelScale, or grid changes.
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
    renderSelectionState(selection, activeHoverOverlay);
  }, [
    selection,
    activeHoverOverlay,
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
      setIsRightClickSampling(false);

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
            renderSelectionState(null);
            onChangeSelection(null);
            return;
          }
          const nextSelection = commitMarqueeSession(session, layerStack);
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
      if (selection && isPointInSelection(selection, point)) {
        const moveSession = startMoveSelectionSession(
          activeLayerBuffer,
          selection,
          point,
          event.altKey,
        );
        sessionRef.current = moveSession;
        renderSelectionState(moveSession.selection);
        return;
      }

      if (selection) {
        onCommitSelection(selection);
      }

      if (selectionShape === 'wand') {
        const wandSelection = resolveWandSelection(
          activeLayerBuffer,
          selection,
          point,
          event.shiftKey,
        );
        renderSelectionState(wandSelection);
        onChangeSelection(wandSelection);
        return;
      }

      const marqueeSession = startMarqueeSession(
        selectionShape,
        point,
        event.shiftKey,
      );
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

      if (advanceDragBoundsSession(session, clampedPoint, event.shiftKey)) {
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

  const cancelActiveInteraction = useCallback(() => {
    finalizeInteraction(true);
  }, [finalizeInteraction]);

  const handlePointerLeave = (): void => {
    if (sessionRef.current.kind === 'idle') {
      updateHover(null);
    }
  };

  return {
    hoverPoint,
    hasCanvasHoverOverlay: activeHoverOverlay !== null,
    isActiveLayerEditable,
    isRightClickSampling,
    cancelActiveInteraction,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    handlePointerLeave,
  };
}
