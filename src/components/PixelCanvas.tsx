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
import type {
  CanvasPreviewOverlay,
  DrawingTool,
  GridPoint,
  HexColor,
  PixelBuffer,
  ShapeFillMode,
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
  const wheelDeltaAccumulatorRef = useRef<number>(0);

  // Freehand stroke state refs
  const isDrawingRef = useRef<boolean>(false);
  const isSamplingRef = useRef<boolean>(false);
  const draftBufferRef = useRef<PixelBuffer | null>(null);
  const lastPointRef = useRef<GridPoint | null>(null);
  const strokeChangedRef = useRef<boolean>(false);

  // Drag-based shape preview state refs
  const isShapingRef = useRef<boolean>(false);
  const shapeStartRef = useRef<GridPoint | null>(null);
  const shapeEndRef = useRef<GridPoint | null>(null);
  const shiftPressedRef = useRef<boolean>(false);

  const [hoverPoint, setHoverPoint] = useState<GridPoint | null>(null);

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

  const renderActiveShapePreview = useCallback(() => {
    if (
      !isShapingRef.current ||
      !shapeStartRef.current ||
      !shapeEndRef.current ||
      !isShapeTool(activeTool)
    ) {
      return;
    }

    const previewPoints = getShapePixels(
      activeTool,
      shapeStartRef.current,
      shapeEndRef.current,
      shapeFillMode,
      shiftPressedRef.current,
    );

    drawBufferToCanvas(buffer, {
      points: previewPoints,
      color: activeColor,
      alpha: SHAPE_PREVIEW_ALPHA,
    });
  }, [activeTool, shapeFillMode, buffer, activeColor, drawBufferToCanvas]);

  // Re-render whenever buffer, zoom, pixelScale, grid visibility, or active preview options change.
  useEffect(() => {
    if (isShapingRef.current) {
      renderActiveShapePreview();
      return;
    }
    const activeBuffer =
      isDrawingRef.current && draftBufferRef.current ? draftBufferRef.current : buffer;
    drawBufferToCanvas(activeBuffer, null);
  }, [buffer, drawBufferToCanvas, renderActiveShapePreview]);

  // Live Shift key toggling during an active shape drag immediately snaps/unsnaps aspect ratio.
  useEffect(() => {
    const handleShiftChange = (event: KeyboardEvent): void => {
      if (event.key !== 'Shift' || !isShapingRef.current) {
        return;
      }
      const nextShift = event.type === 'keydown';
      if (shiftPressedRef.current !== nextShift) {
        shiftPressedRef.current = nextShift;
        renderActiveShapePreview();
      }
    };

    window.addEventListener('keydown', handleShiftChange);
    window.addEventListener('keyup', handleShiftChange);
    return () => {
      window.removeEventListener('keydown', handleShiftChange);
      window.removeEventListener('keyup', handleShiftChange);
    };
  }, [renderActiveShapePreview]);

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

  const finalizeInteraction = useCallback(
    (cancelShape: boolean = false) => {
      if (isSamplingRef.current) {
        isSamplingRef.current = false;
      }

      if (isShapingRef.current) {
        const start = shapeStartRef.current;
        const end = shapeEndRef.current;
        const constrainAspect = shiftPressedRef.current;

        isShapingRef.current = false;
        shapeStartRef.current = null;
        shapeEndRef.current = null;
        shiftPressedRef.current = false;

        if (!cancelShape && start && end && isShapeTool(activeTool)) {
          const finalPoints = getShapePixels(
            activeTool,
            start,
            end,
            shapeFillMode,
            constrainAspect,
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
    },
    [activeTool, shapeFillMode, buffer, activeColor, drawBufferToCanvas, onCommitBuffer],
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
        drawBufferToCanvas(result.buffer, null);
        onCommitBuffer(result.buffer);
      }
      return;
    }

    if (isShapeTool(activeTool)) {
      isShapingRef.current = true;
      shapeStartRef.current = point;
      shapeEndRef.current = point;
      shiftPressedRef.current = event.shiftKey;
      renderActiveShapePreview();
      return;
    }

    // Pencil or Eraser: begin continuous drag stroke with Bresenham interpolation.
    const initialResult = applyDrawingTool(buffer, activeTool, point, activeColor);
    isDrawingRef.current = true;
    draftBufferRef.current = initialResult.buffer;
    lastPointRef.current = point;
    strokeChangedRef.current = initialResult.changed;

    if (initialResult.changed) {
      drawBufferToCanvas(initialResult.buffer, null);
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    if (isShapingRef.current) {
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

      const prevEnd = shapeEndRef.current;
      const shiftChanged = shiftPressedRef.current !== event.shiftKey;
      const pointChanged =
        !prevEnd || prevEnd.x !== clampedPoint.x || prevEnd.y !== clampedPoint.y;

      if (pointChanged || shiftChanged) {
        shapeEndRef.current = clampedPoint;
        shiftPressedRef.current = event.shiftKey;
        renderActiveShapePreview();
      }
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
      drawBufferToCanvas(nextResult.buffer, null);
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    if (isShapingRef.current) {
      shiftPressedRef.current = event.shiftKey;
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
    if (!isDrawingRef.current && !isSamplingRef.current && !isShapingRef.current) {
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
