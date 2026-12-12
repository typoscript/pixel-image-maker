import { TOOL_LABELS } from '../constants/editor';
import type {
  DrawingTool,
  GridDimensions,
  GridPoint,
  PixelColor,
  PixelSelection,
  SelectionShape,
  ShapeFillMode,
} from '../types';

export interface StatusBarProps {
  dimensions: GridDimensions;
  activeLayerName: string;
  isActiveLayerVisible: boolean;
  activeTool: DrawingTool;
  selectionShape: SelectionShape;
  shapeFillMode: ShapeFillMode;
  hoverPoint: GridPoint | null;
  hoveredColor: PixelColor;
  selection: PixelSelection | null;
}

/**
 * Bottom status bar displaying active canvas dimensions, layer name, active tool,
 * hovered pixel coordinates/color, and contextual keyboard hints.
 */
export function StatusBar({
  dimensions,
  activeLayerName,
  isActiveLayerVisible,
  activeTool,
  selectionShape,
  shapeFillMode,
  hoverPoint,
  hoveredColor,
  selection,
}: StatusBarProps) {
  return (
    <footer className="status-bar" aria-label="Editor Status">
      <div className="status-group">
        <span className="status-item">
          Canvas:{' '}
          <span className="status-mono">
            {dimensions.width}x{dimensions.height}
          </span>
        </span>
        <span className="status-item">
          Layer:{' '}
          <span className="status-mono">
            {activeLayerName}
            {!isActiveLayerVisible ? ' (Hidden)' : ''}
          </span>
        </span>
        <span className="status-item">
          Tool: <span className="status-mono">{TOOL_LABELS[activeTool]}</span>
        </span>
        {activeTool === 'select' && (
          <span className="status-item">
            Mask:{' '}
            <span className="status-mono">
              {selectionShape === 'rectangle'
                ? 'Rect'
                : selectionShape === 'ellipse'
                  ? 'Ellipse'
                  : 'Wand'}
            </span>
          </span>
        )}
        {(activeTool === 'rectangle' || activeTool === 'ellipse') && (
          <span className="status-item">
            Mode:{' '}
            <span className="status-mono">
              {shapeFillMode === 'outline' ? 'Outline' : 'Filled'}
            </span>
          </span>
        )}
        <span className="status-item">
          Cursor:{' '}
          <span className="status-mono">
            {hoverPoint ? `${hoverPoint.x}, ${hoverPoint.y}` : '--'}
          </span>
        </span>
        {hoverPoint && (
          <span className="status-item">
            Pixel:{' '}
            {hoveredColor ? (
              <>
                <span
                  className="status-color-dot"
                  style={{ backgroundColor: hoveredColor }}
                />
                <span className="status-mono">{hoveredColor.toUpperCase()}</span>
              </>
            ) : (
              <span className="status-mono">Transparent</span>
            )}
          </span>
        )}
      </div>

      <div className="status-group">
        <span>
          {selection
            ? `Selected ${selection.basePoints.length} px · Drag / Arrows to move · Enter apply · Del clear · Esc cancel`
            : '[ / ] Tabs · 1-9 Colors · M Select · ? Help'}
        </span>
      </div>
    </footer>
  );
}
