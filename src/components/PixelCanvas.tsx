import { useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { getToolCursor } from '../constants/toolCursors';
import { getCanvasDimensions, gridPointToCanvasRect } from '../engine/canvasRenderer';
import { isPointInSelection } from '../engine/selection';
import { useCanvasInteraction } from '../hooks/useCanvasInteraction';
import { useCanvasPan } from '../hooks/useCanvasPan';
import { useCanvasTouchGestures } from '../hooks/useCanvasTouchGestures';
import { useCanvasWheelZoom } from '../hooks/useCanvasWheelZoom';
import { SelectionTransformOverlay } from './SelectionTransformOverlay';
import type {
  CanvasToolOptions,
  GridPoint,
  HexColor,
  LayerStack,
  PixelBuffer,
  PixelSelection,
} from '../types';

export interface PixelCanvasProps {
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
  onZoomIn?: () => void;
  onZoomOut?: () => void;
}

/**
 * Interactive single-`<canvas>` viewport rendering multi-layer stacks via `canvasRenderer`,
 * delegating pointer state transitions to `useCanvasInteraction`.
 */
export function PixelCanvas({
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
  onZoomIn,
  onZoomOut,
}: PixelCanvasProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useCanvasWheelZoom(viewportRef, onZoomIn, onZoomOut);

  const {
    isSpacePressed,
    isPanning,
    handleViewportPointerDown,
    handleViewportPointerMove,
    handleViewportPointerUp,
    handleViewportPointerCancel,
  } = useCanvasPan(viewportRef);

  const {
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
  } = useCanvasInteraction({
    canvasRef,
    layerStack,
    compositedBuffer,
    toolOptions,
    selection,
    pixelScale,
    zoom,
    suppressHoverPreview: isSpacePressed || isPanning,
    onCommitActiveLayerBuffer,
    onChangeSelection,
    onCommitSelection,
    onPickColor,
    onHoverPoint,
  });

  const {
    isTouchGesturing,
    isTouchGestureActive,
    handleTouchPointerDownCapture,
    handleTouchPointerMoveCapture,
    handleTouchPointerUpCapture,
    handleTouchPointerCancelCapture,
  } = useCanvasTouchGestures({
    viewportRef,
    onZoomIn,
    onZoomOut,
    onCancelActiveDrawing: cancelActiveInteraction,
  });

  const canvasDimensions = getCanvasDimensions(layerStack, { pixelScale, zoom });
  const isHoveringSelection = Boolean(
    toolOptions.activeTool === 'select' &&
      (toolOptions.selectionCombineMode ?? 'replace') === 'replace' &&
      selection &&
      hoverPoint &&
      isPointInSelection(selection, hoverPoint),
  );
  const activeOverlaySelection = liveTransformSelection ?? selection;
  const shouldRenderTransformOverlay = Boolean(
    toolOptions.activeTool === 'select' &&
      isActiveLayerEditable &&
      activeOverlaySelection &&
      !isSpacePressed &&
      !isPanning &&
      !isTouchGesturing,
  );
  const shouldRenderDomHoverBox = Boolean(
    hoverPoint &&
      !hasCanvasHoverOverlay &&
      !isHoveringSelection &&
      !isSelectionInteractionActive &&
      !isSpacePressed &&
      !isPanning &&
      !isTouchGesturing,
  );

  let hoverRect: { x: number; y: number; width: number; height: number } | null = null;
  if (shouldRenderDomHoverBox && hoverPoint) {
    const isBrushTool =
      toolOptions.activeTool === 'pencil' ||
      toolOptions.activeTool === 'eraser' ||
      toolOptions.activeTool === 'shade';
    const effectiveBrushSize = isBrushTool ? Math.max(1, toolOptions.brushSize) : 1;
    const offset = Math.floor((effectiveBrushSize - 1) / 2);
    const minX = Math.max(0, hoverPoint.x - offset);
    const minY = Math.max(0, hoverPoint.y - offset);
    const maxX = Math.min(
      layerStack.width - 1,
      hoverPoint.x - offset + effectiveBrushSize - 1,
    );
    const maxY = Math.min(
      layerStack.height - 1,
      hoverPoint.y - offset + effectiveBrushSize - 1,
    );

    if (maxX >= minX && maxY >= minY) {
      const topLeft = gridPointToCanvasRect({ x: minX, y: minY }, { pixelScale, zoom });
      const bottomRight = gridPointToCanvasRect(
        { x: maxX, y: maxY },
        { pixelScale, zoom },
      );
      hoverRect = {
        x: topLeft.x,
        y: topLeft.y,
        width: bottomRight.x + bottomRight.width - topLeft.x,
        height: bottomRight.y + bottomRight.height - topLeft.y,
      };
    }
  }
  const canvasCursor = isPanning
    ? 'grabbing'
    : isSpacePressed
      ? 'grab'
      : isRightClickSampling
        ? getToolCursor('eyedropper', toolOptions.shapeFillMode, false)
        : getToolCursor(
            toolOptions.activeTool,
            toolOptions.shapeFillMode,
            !isActiveLayerEditable,
            toolOptions.selectionShape,
            isHoveringSelection,
          );

  const handleCanvasPointerDown = (
    event: ReactPointerEvent<HTMLCanvasElement>,
  ): void => {
    if (
      isSpacePressed ||
      isPanning ||
      isTouchGestureActive() ||
      event.button === 1
    ) {
      return;
    }
    handlePointerDown(event);
  };

  const handleCanvasPointerMove = (
    event: ReactPointerEvent<HTMLCanvasElement>,
  ): void => {
    if (isTouchGestureActive()) {
      return;
    }
    handlePointerMove(event);
  };

  const handleCanvasPointerUp = (
    event: ReactPointerEvent<HTMLCanvasElement>,
  ): void => {
    if (isTouchGestureActive()) {
      return;
    }
    handlePointerUp(event);
  };

  return (
    <div
      ref={viewportRef}
      className={`canvas-viewport ${isPanning || isTouchGesturing ? 'is-panning' : isSpacePressed ? 'is-pan-ready' : ''}`.trim()}
      aria-label="Pixel Canvas Viewport"
      onPointerDownCapture={handleTouchPointerDownCapture}
      onPointerMoveCapture={handleTouchPointerMoveCapture}
      onPointerUpCapture={handleTouchPointerUpCapture}
      onPointerCancelCapture={handleTouchPointerCancelCapture}
      onPointerDown={handleViewportPointerDown}
      onPointerMove={handleViewportPointerMove}
      onPointerUp={handleViewportPointerUp}
      onPointerCancel={handleViewportPointerCancel}
      onMouseDown={(event) => {
        if (event.button === 1) {
          event.preventDefault();
        }
      }}
    >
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
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handlePointerCancel}
          onPointerLeave={handlePointerLeave}
          onContextMenu={(event) => event.preventDefault()}
        />
        {shouldRenderTransformOverlay && activeOverlaySelection && (
          <SelectionTransformOverlay
            selection={activeOverlaySelection}
            pixelScale={pixelScale}
            zoom={zoom}
            algorithm={toolOptions.transformAlgorithm ?? 'rotsprite'}
            hudText={transformHudText}
            hideHandles={isSelectionInteractionActive && transformHudText === null}
            onHandlePointerDown={handleTransformHandlePointerDown}
            onHandlePointerMove={handleTransformHandlePointerMove}
            onHandlePointerUp={handleTransformHandlePointerUp}
            onHandlePointerCancel={handleTransformHandlePointerCancel}
          />
        )}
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
