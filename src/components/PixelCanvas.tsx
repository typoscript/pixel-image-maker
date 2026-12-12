import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { getToolCursor } from '../constants/toolCursors';
import {
  clientPointToGridPoint,
  getCanvasDimensions,
  gridPointToCanvasRect,
  renderLayerStackToCanvas,
} from '../engine/canvasRenderer';
import {
  applyDrawingTool,
  drawPixelPoints,
  getShapePixels,
  isShapeTool,
} from '../engine/drawingTools';
import { getActiveLayer } from '../engine/layers';
import {
  commitSelectionToBuffer,
  createSelectionFromBounds,
  createWandSelection,
  getSelectionMaskPoints,
  getTranslatedSelectionPoints,
  isPointInSelection,
  liftSelectionPixels,
} from '../engine/selection';
import { useCanvasWheelZoom } from '../hooks/useCanvasWheelZoom';
import type {
  CanvasPreviewOverlay,
  CanvasSelectionOverlay,
  DrawingTool,
  GridPoint,
  HexColor,
  LayerStack,
  PixelBuffer,
  PixelSelection,
  SelectionShape,
  ShapeFillMode,
  ShapeTool,
} from '../types';

export interface PixelCanvasProps {
  layerStack: LayerStack;
  compositedBuffer: PixelBuffer;
  activeTool: DrawingTool;
  shapeFillMode: ShapeFillMode;
  selectionShape: SelectionShape;
  selection: PixelSelection | null;
  activeColor: HexColor;
  showGrid: boolean;
  pixelScale: number;
  zoom: number;
  onCommitActiveLayerBuffer: (nextBuffer: PixelBuffer) => void;
  onChangeSelection: (nextSelection: PixelSelection | null) => void;
  onCommitSelection: (selectionToCommit?: PixelSelection | null) => void;
  onPickColor: (color: HexColor) => void;
  onHoverPoint?: (point: GridPoint | null) => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
}

type InteractionSession =
  | { kind: 'idle' }
  | { kind: 'sample' }
  | {
      kind: 'stroke';
      tool: 'pencil' | 'eraser';
      draftBuffer: PixelBuffer;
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

function getUnclampedGridPoint(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  clientX: number,
  clientY: number,
): GridPoint | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return null;
  }
  return {
    x: Math.floor(((clientX - rect.left) / rect.width) * width),
    y: Math.floor(((clientY - rect.top) / rect.height) * height),
  };
}

/**
 * Interactive single-`<canvas>` viewport rendering multi-layer stacks via `canvasRenderer`,
 * supporting freehand strokes, live drag-based shapes, and marquee selection/move.
 */
export function PixelCanvas({
  layerStack,
  compositedBuffer,
  activeTool,
  shapeFillMode,
  selectionShape,
  selection,
  activeColor,
  showGrid,
  pixelScale,
  zoom,
  onCommitActiveLayerBuffer,
  onChangeSelection,
  onCommitSelection,
  onPickColor,
  onHoverPoint,
  onZoomIn,
  onZoomOut,
}: PixelCanvasProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sessionRef = useRef<InteractionSession>(IDLE_SESSION);

  const [hoverPoint, setHoverPoint] = useState<GridPoint | null>(null);

  const activeLayer = getActiveLayer(layerStack);
  const activeLayerBuffer = activeLayer.buffer;
  const isActiveLayerEditable = activeLayer.visible;

  useCanvasWheelZoom(viewportRef, onZoomIn, onZoomOut);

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
          previewOverlay,
          selectionOverlay,
        },
        activeLayerDraft,
      );
    },
    [layerStack, pixelScale, zoom, showGrid],
  );

  const renderShapeSession = useCallback(
    (session: Extract<InteractionSession, { kind: 'shape' }>) => {
      const previewPoints = getShapePixels(
        session.tool,
        session.start,
        session.end,
        shapeFillMode,
        session.shiftPressed,
      );

      drawStackToCanvas(null, {
        points: previewPoints,
        color: activeColor,
        alpha: SHAPE_PREVIEW_ALPHA,
      });
    },
    [shapeFillMode, activeColor, drawStackToCanvas],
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
    if (session.kind === 'stroke') {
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
            const result = drawPixelPoints(activeLayerBuffer, finalPoints, activeColor);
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
        case 'stroke': {
          if (session.changed) {
            onCommitActiveLayerBuffer(session.draftBuffer);
          }
          return;
        }
      }
    },
    [
      shapeFillMode,
      activeLayerBuffer,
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
        const moveSession: Extract<InteractionSession, { kind: 'move-selection' }> = {
          kind: 'move-selection',
          selection: lifted,
          dragOrigin: point,
          startOffsetX: lifted.offsetX,
          startOffsetY: lifted.offsetY,
        };
        sessionRef.current = moveSession;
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
      const result = applyDrawingTool(activeLayerBuffer, 'fill', point, activeColor);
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

    const initialResult = applyDrawingTool(
      activeLayerBuffer,
      activeTool,
      point,
      activeColor,
    );
    sessionRef.current = {
      kind: 'stroke',
      tool: activeTool,
      draftBuffer: initialResult.buffer,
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

    if (session.kind === 'shape') {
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
        renderShapeSession(session);
      }
      return;
    }

    if (session.kind === 'marquee') {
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
        renderMarqueeSession(session);
      }
      return;
    }

    if (session.kind === 'move-selection') {
      const rawPoint = getUnclampedGridPoint(
        canvas,
        layerStack.width,
        layerStack.height,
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

    const nextResult = applyDrawingTool(
      session.draftBuffer,
      session.tool,
      point,
      activeColor,
      session.lastPoint ?? undefined,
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

  const canvasDimensions = getCanvasDimensions(layerStack, { pixelScale, zoom });
  const hoverRect = hoverPoint
    ? gridPointToCanvasRect(hoverPoint, { pixelScale, zoom })
    : null;
  const isHoveringSelection = Boolean(
    activeTool === 'select' &&
      selection &&
      hoverPoint &&
      isPointInSelection(selection, hoverPoint),
  );
  const canvasCursor = getToolCursor(
    activeTool,
    shapeFillMode,
    !isActiveLayerEditable,
    selectionShape,
    isHoveringSelection,
  );

  return (
    <div ref={viewportRef} className="canvas-viewport" aria-label="Pixel Canvas Viewport">
      <div
        className="canvas-frame"
        style={{
          width: `${canvasDimensions.width}px`,
          height: `${canvasDimensions.height}px`,
        }}
      >
        <canvas
          ref={canvasRef}
          className="pixel-canvas"
          style={{ cursor: canvasCursor }}
          width={canvasDimensions.width}
          height={canvasDimensions.height}
          aria-label="Pixel Art Canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onPointerLeave={handlePointerLeave}
          onContextMenu={(event) => event.preventDefault()}
        />
        {hoverRect && !isHoveringSelection && (
          <div
            className="canvas-hover-box"
            aria-hidden="true"
            style={{
              left: `${hoverRect.x}px`,
              top: `${hoverRect.y}px`,
              width: `${hoverRect.width}px`,
              height: `${hoverRect.height}px`,
            }}
          />
        )}
      </div>
    </div>
  );
}
