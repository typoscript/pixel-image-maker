import type { DrawingTool, GridPoint, HexColor, PixelBuffer } from '../types';

export interface PixelCanvasProps {
  buffer: PixelBuffer;
  activeTool: DrawingTool;
  activeColor: HexColor;
  showGrid: boolean;
  pixelScale: number;
  onPointerStroke?: (point: GridPoint, previousPoint?: GridPoint) => void;
  onStrokeComplete?: () => void;
}

/**
 * Interactive single-`<canvas>` viewport for rendering and editing the pixel grid.
 */
export function PixelCanvas({
  buffer,
  activeTool,
  activeColor,
  showGrid,
  pixelScale,
  onPointerStroke,
  onStrokeComplete,
}: PixelCanvasProps) {
  // TODO: Connect pointer events and `renderPixelBufferToCanvas` via a canvas ref.
  void buffer;
  void activeTool;
  void activeColor;
  void showGrid;
  void pixelScale;
  void onPointerStroke;
  void onStrokeComplete;

  return (
    <div aria-label="Pixel Canvas Viewport">
      <canvas aria-label="Pixel Art Canvas" />
    </div>
  );
}
