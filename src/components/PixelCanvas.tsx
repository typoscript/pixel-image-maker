import { useRef } from 'react';
import { getToolCursor } from '../constants/toolCursors';
import { getCanvasDimensions, gridPointToCanvasRect } from '../engine/canvasRenderer';
import { isPointInSelection } from '../engine/selection';
import { useCanvasInteraction } from '../hooks/useCanvasInteraction';
import { useCanvasWheelZoom } from '../hooks/useCanvasWheelZoom';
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
    hoverPoint,
    isActiveLayerEditable,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    handlePointerLeave,
  } = useCanvasInteraction({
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
  });

  const canvasDimensions = getCanvasDimensions(layerStack, { pixelScale, zoom });
  const hoverRect = hoverPoint
    ? gridPointToCanvasRect(hoverPoint, { pixelScale, zoom })
    : null;
  const isHoveringSelection = Boolean(
    toolOptions.activeTool === 'select' &&
      selection &&
      hoverPoint &&
      isPointInSelection(selection, hoverPoint),
  );
  const canvasCursor = getToolCursor(
    toolOptions.activeTool,
    toolOptions.shapeFillMode,
    !isActiveLayerEditable,
    toolOptions.selectionShape,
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
