import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  clientPointToGridPoint,
  getCanvasDimensions,
  gridPointToCanvasRect,
  renderPixelBufferToCanvas,
} from '../engine/canvasRenderer';
import { applyDrawingTool } from '../engine/drawingTools';
import type { DrawingTool, GridPoint, HexColor, PixelBuffer } from '../types';

export interface PixelCanvasProps {
  buffer: PixelBuffer;
  activeTool: DrawingTool;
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

/**
 * Interactive single-`<canvas>` viewport that connects `canvasRenderer` and `drawingTools`
 * for lag-free pixel editing up to `100x100`.
 */
export function PixelCanvas({
  buffer,
  activeTool,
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
  const wheelDeltaAccumulatorRef = useRef<number>(0);
  const isDrawingRef = useRef<boolean>(false);
  const isSamplingRef = useRef<boolean>(false);
  const draftBufferRef = useRef<PixelBuffer | null>(null);
  const lastPointRef = useRef<GridPoint | null>(null);
  const strokeChangedRef = useRef<boolean>(false);

  const [hoverPoint, setHoverPoint] = useState<GridPoint | null>(null);

  const drawBufferToCanvas = useCallback(
    (targetBuffer: PixelBuffer) => {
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
      });
    },
    [pixelScale, zoom, showGrid],
  );

  // Re-render whenever buffer, zoom, pixelScale, or grid visibility changes.
  useEffect(() => {
    const activeBuffer =
      isDrawingRef.current && draftBufferRef.current ? draftBufferRef.current : buffer;
    drawBufferToCanvas(activeBuffer);
  }, [buffer, drawBufferToCanvas]);

  // Intercept Ctrl/Cmd + Wheel (including trackpad pinch) on the viewport for canvas-only zoom.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || (!onZoomIn && !onZoomOut)) {
      return;
    }

    const WHEEL_ZOOM_THRESHOLD = 24;

    const handleWheel = (event: WheelEvent): void => {
      if (!event.ctrlKey && !event.metaKey) {
        return;
      }

      event.preventDefault();
      if (event.deltaY === 0) {
        return;
      }

      // Reset accumulated delta if scroll/pinch direction reverses.
      if (
        wheelDeltaAccumulatorRef.current !== 0 &&
        Math.sign(wheelDeltaAccumulatorRef.current) !== Math.sign(event.deltaY)
      ) {
        wheelDeltaAccumulatorRef.current = 0;
      }

      wheelDeltaAccumulatorRef.current += event.deltaY;

      if (Math.abs(wheelDeltaAccumulatorRef.current) >= WHEEL_ZOOM_THRESHOLD) {
        if (wheelDeltaAccumulatorRef.current < 0) {
          onZoomIn?.();
        } else {
          onZoomOut?.();
        }
        wheelDeltaAccumulatorRef.current = 0;
      }
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      viewport.removeEventListener('wheel', handleWheel);
      wheelDeltaAccumulatorRef.current = 0;
    };
  }, [onZoomIn, onZoomOut]);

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

  const finalizeStroke = useCallback(() => {
    if (isSamplingRef.current) {
      isSamplingRef.current = false;
    }
    if (!isDrawingRef.current) {
      return;
    }

    isDrawingRef.current = false;
    lastPointRef.current = null;

    const committedBuffer = draftBufferRef.current;
    const didChange = strokeChangedRef.current;
    draftBufferRef.current = null;
    strokeChangedRef.current = false;

    if (didChange && committedBuffer) {
      onCommitBuffer(committedBuffer);
    }
  }, [onCommitBuffer]);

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
      isSamplingRef.current = true;
      const result = applyDrawingTool(buffer, 'eyedropper', point, activeColor);
      if (result.pickedColor) {
        onPickColor(result.pickedColor);
      }
      return;
    }

    if (activeTool === 'fill') {
      const result = applyDrawingTool(buffer, 'fill', point, activeColor);
      if (result.changed) {
        drawBufferToCanvas(result.buffer);
        onCommitBuffer(result.buffer);
      }
      return;
    }

    // Pencil or Eraser: begin continuous drag stroke with Bresenham interpolation.
    const initialResult = applyDrawingTool(buffer, activeTool, point, activeColor);
    isDrawingRef.current = true;
    draftBufferRef.current = initialResult.buffer;
    lastPointRef.current = point;
    strokeChangedRef.current = initialResult.changed;

    if (initialResult.changed) {
      drawBufferToCanvas(initialResult.buffer);
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const currentBuffer = draftBufferRef.current ?? buffer;
    const point = clientPointToGridPoint(
      canvas,
      currentBuffer,
      event.clientX,
      event.clientY,
    );
    updateHover(point);

    if (isSamplingRef.current) {
      if (point) {
        const sample = applyDrawingTool(buffer, 'eyedropper', point, activeColor);
        if (sample.pickedColor) {
          onPickColor(sample.pickedColor);
        }
      }
      return;
    }

    if (!isDrawingRef.current || !draftBufferRef.current) {
      return;
    }

    if (!point) {
      lastPointRef.current = null;
      return;
    }

    if (
      lastPointRef.current &&
      lastPointRef.current.x === point.x &&
      lastPointRef.current.y === point.y
    ) {
      return;
    }

    const nextResult = applyDrawingTool(
      draftBufferRef.current,
      activeTool,
      point,
      activeColor,
      lastPointRef.current ?? undefined,
    );

    draftBufferRef.current = nextResult.buffer;
    lastPointRef.current = point;

    if (nextResult.changed) {
      strokeChangedRef.current = true;
      drawBufferToCanvas(nextResult.buffer);
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    finalizeStroke();
  };

  const handlePointerLeave = (): void => {
    if (!isDrawingRef.current && !isSamplingRef.current) {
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
          onPointerCancel={handlePointerUp}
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
