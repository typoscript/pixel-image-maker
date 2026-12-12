import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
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
import { useCanvasWheelZoom } from '../hooks/useCanvasWheelZoom';
import type {
  CanvasPreviewOverlay,
  DrawingTool,
  GridPoint,
  HexColor,
  LayerStack,
  PixelBuffer,
  ShapeFillMode,
  ShapeTool,
} from '../types';

export interface PixelCanvasProps {
  layerStack: LayerStack;
  compositedBuffer: PixelBuffer;
  activeTool: DrawingTool;
  shapeFillMode: ShapeFillMode;
  activeColor: HexColor;
  showGrid: boolean;
  pixelScale: number;
  zoom: number;
  onCommitActiveLayerBuffer: (nextBuffer: PixelBuffer) => void;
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
    };

const IDLE_SESSION: InteractionSession = { kind: 'idle' };
const SHAPE_PREVIEW_ALPHA = 0.72;

/**
 * Interactive single-`<canvas>` viewport that renders multi-layer stacks via `canvasRenderer`
 * and applies drawing/shape tools to the active layer (with eyedropper sampling the composite).
 */
export function PixelCanvas({
  layerStack,
  compositedBuffer,
  activeTool,
  shapeFillMode,
  activeColor,
  showGrid,
  pixelScale,
  zoom,
  onCommitActiveLayerBuffer,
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

  // Cancel any stale session if the active layer or canvas dimensions change externally.
  useEffect(() => {
    sessionRef.current = IDLE_SESSION;
  }, [layerStack.activeLayerId, layerStack.width, layerStack.height]);

  // Re-render whenever layer stack, zoom, pixelScale, grid visibility, or preview options change.
  useEffect(() => {
    const session = sessionRef.current;
    if (session.kind === 'shape') {
      renderShapeSession(session);
      return;
    }
    const draft = session.kind === 'stroke' ? session.draftBuffer : null;
    drawStackToCanvas(draft, null);
  }, [drawStackToCanvas, renderShapeSession]);

  // Live Shift key toggling during an active shape drag immediately snaps/unsnaps aspect ratio.
  useEffect(() => {
    const handleShiftChange = (event: KeyboardEvent): void => {
      const session = sessionRef.current;
      if (event.key !== 'Shift' || session.kind !== 'shape') {
        return;
      }

      const nextShift = event.type === 'keydown';
      if (session.shiftPressed !== nextShift) {
        session.shiftPressed = nextShift;
        renderShapeSession(session);
      }
    };

    window.addEventListener('keydown', handleShiftChange);
    window.addEventListener('keyup', handleShiftChange);
    return () => {
      window.removeEventListener('keydown', handleShiftChange);
      window.removeEventListener('keyup', handleShiftChange);
    };
  }, [renderShapeSession]);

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
    (cancelShape: boolean = false) => {
      const session = sessionRef.current;
      sessionRef.current = IDLE_SESSION;

      switch (session.kind) {
        case 'idle':
        case 'sample':
          return;
        case 'shape': {
          if (!cancelShape) {
            const finalPoints = getShapePixels(
              session.tool,
              session.start,
              session.end,
              shapeFillMode,
              session.shiftPressed,
            );
            const result = drawPixelPoints(activeLayerBuffer, finalPoints, activeColor);
            if (result.changed) {
              drawStackToCanvas(result.buffer, null);
              onCommitActiveLayerBuffer(result.buffer);
              return;
            }
          }
          drawStackToCanvas(null, null);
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
      drawStackToCanvas,
      onCommitActiveLayerBuffer,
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

    if (activeTool === 'fill') {
      const result = applyDrawingTool(activeLayerBuffer, 'fill', point, activeColor);
      if (result.changed) {
        drawStackToCanvas(result.buffer, null);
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
      drawStackToCanvas(initialResult.buffer, null);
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
      drawStackToCanvas(nextResult.buffer, null);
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

  const toolClassName =
    activeTool === 'eyedropper'
      ? 'tool-eyedropper'
      : activeTool === 'fill'
        ? 'tool-fill'
        : !isActiveLayerEditable
          ? 'tool-locked'
          : '';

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
          className={`pixel-canvas ${toolClassName}`.trim()}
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
        {hoverRect && (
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
