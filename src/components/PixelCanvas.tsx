import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  clientPointToGridPoint,
  getCanvasDimensions,
  gridPointToCanvasRect,
  renderPixelBufferToCanvas,
} from '../engine/canvasRenderer';
import {
  applyDrawingTool,
  drawPixelPoints,
  getShapePixels,
  isShapeTool,
} from '../engine/drawingTools';
import { useCanvasWheelZoom } from '../hooks/useCanvasWheelZoom';
import type {
  CanvasPreviewOverlay,
  DrawingTool,
  GridPoint,
  HexColor,
  PixelBuffer,
  ShapeFillMode,
  ShapeTool,
} from '../types';

export interface PixelCanvasProps {
  buffer: PixelBuffer;
  activeTool: DrawingTool;
  shapeFillMode: ShapeFillMode;
  activeColor: HexColor;
  showGrid: boolean;
  pixelScale: number;
  zoom: number;
  onCommitBuffer: (nextBuffer: PixelBuffer) => void;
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
 * Interactive single-`<canvas>` viewport that connects `canvasRenderer` and `drawingTools`
 * for lag-free pixel editing and live drag-based shape previews up to `100x100`.
 */
export function PixelCanvas({
  buffer,
  activeTool,
  shapeFillMode,
  activeColor,
  showGrid,
  pixelScale,
  zoom,
  onCommitBuffer,
  onPickColor,
  onHoverPoint,
  onZoomIn,
  onZoomOut,
}: PixelCanvasProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sessionRef = useRef<InteractionSession>(IDLE_SESSION);

  const [hoverPoint, setHoverPoint] = useState<GridPoint | null>(null);

  useCanvasWheelZoom(viewportRef, onZoomIn, onZoomOut);

  const drawBufferToCanvas = useCallback(
    (targetBuffer: PixelBuffer, previewOverlay: CanvasPreviewOverlay | null = null) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return;
      }
      renderPixelBufferToCanvas(ctx, targetBuffer, {
        pixelScale,
        zoom,
        showGrid,
        previewOverlay,
      });
    },
    [pixelScale, zoom, showGrid],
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

      drawBufferToCanvas(buffer, {
        points: previewPoints,
        color: activeColor,
        alpha: SHAPE_PREVIEW_ALPHA,
      });
    },
    [shapeFillMode, buffer, activeColor, drawBufferToCanvas],
  );

  // Re-render whenever buffer, zoom, pixelScale, grid visibility, or active preview options change.
  useEffect(() => {
    const session = sessionRef.current;
    if (session.kind === 'shape') {
      renderShapeSession(session);
      return;
    }
    const targetBuffer = session.kind === 'stroke' ? session.draftBuffer : buffer;
    drawBufferToCanvas(targetBuffer, null);
  }, [buffer, drawBufferToCanvas, renderShapeSession]);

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
            const result = drawPixelPoints(buffer, finalPoints, activeColor);
            if (result.changed) {
              drawBufferToCanvas(result.buffer, null);
              onCommitBuffer(result.buffer);
              return;
            }
          }
          drawBufferToCanvas(buffer, null);
          return;
        }
        case 'stroke': {
          if (session.changed) {
            onCommitBuffer(session.draftBuffer);
          }
          return;
        }
      }
    },
    [shapeFillMode, buffer, activeColor, drawBufferToCanvas, onCommitBuffer],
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

    const point = clientPointToGridPoint(canvas, buffer, event.clientX, event.clientY);
    updateHover(point);

    if (!point) {
      return;
    }

    if (activeTool === 'eyedropper') {
      sessionRef.current = { kind: 'sample' };
      const result = applyDrawingTool(buffer, 'eyedropper', point, activeColor);
      if (result.pickedColor) {
        onPickColor(result.pickedColor);
      }
      return;
    }

    if (activeTool === 'fill') {
      const result = applyDrawingTool(buffer, 'fill', point, activeColor);
      if (result.changed) {
        drawBufferToCanvas(result.buffer, null);
        onCommitBuffer(result.buffer);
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

    // Pencil or Eraser: begin continuous drag stroke with Bresenham interpolation.
    const initialResult = applyDrawingTool(buffer, activeTool, point, activeColor);
    sessionRef.current = {
      kind: 'stroke',
      tool: activeTool,
      draftBuffer: initialResult.buffer,
      lastPoint: point,
      changed: initialResult.changed,
    };

    if (initialResult.changed) {
      drawBufferToCanvas(initialResult.buffer, null);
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
        buffer,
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

    const currentBuffer = session.kind === 'stroke' ? session.draftBuffer : buffer;
    const point = clientPointToGridPoint(
      canvas,
      currentBuffer,
      event.clientX,
      event.clientY,
    );
    updateHover(point);

    if (session.kind === 'sample') {
      if (point) {
        const sample = applyDrawingTool(buffer, 'eyedropper', point, activeColor);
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
      drawBufferToCanvas(nextResult.buffer, null);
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

  const canvasDimensions = getCanvasDimensions(buffer, { pixelScale, zoom });
  const hoverRect = hoverPoint
    ? gridPointToCanvasRect(hoverPoint, { pixelScale, zoom })
    : null;

  const toolClassName =
    activeTool === 'eyedropper'
      ? 'tool-eyedropper'
      : activeTool === 'fill'
        ? 'tool-fill'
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
