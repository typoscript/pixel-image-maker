import { TOOL_LABELS } from '../constants/editor';
import { getUnclippedSelectionBounds } from '../engine/freeTransform';
import type {
  BrushShape,
  CustomStampBrush,
  DitherPattern,
  DrawingTool,
  GradientDitherMatrix,
  GradientType,
  GridDimensions,
  GridPoint,
  MajorGridInterval,
  PixelColor,
  PixelSelection,
  SelectionCombineMode,
  SelectionShape,
  ShadeMode,
  ShapeFillMode,
  SymmetryMode,
} from '../types';

export interface StatusBarProps {
  dimensions: GridDimensions;
  activeLayerName: string;
  isActiveLayerVisible: boolean;
  isActiveLayerAlphaLocked: boolean;
  activeTool: DrawingTool;
  brushSize: number;
  brushShape?: BrushShape;
  customBrush?: CustomStampBrush | null;
  pixelPerfect: boolean;
  ditherMode: boolean;
  ditherPattern?: DitherPattern;
  shadeMode: ShadeMode;
  selectionShape: SelectionShape;
  selectionCombineMode?: SelectionCombineMode;
  contiguous?: boolean;
  gradientType?: GradientType;
  gradientDither?: GradientDitherMatrix;
  gradientToTransparent?: boolean;
  shapeFillMode: ShapeFillMode;
  symmetryMode: SymmetryMode;
  majorGridInterval: MajorGridInterval;
  hoverPoint: GridPoint | null;
  hoveredColor: PixelColor;
  selection: PixelSelection | null;
  saveStatusText: string | null;
  saveStatusIsError?: boolean;
}

const SYMMETRY_STATUS_LABELS: Record<Exclude<SymmetryMode, 'none'>, string> = {
  horizontal: 'Horizontal',
  vertical: 'Vertical',
  both: '4-Way',
};

const DITHER_STATUS_LABELS: Record<DitherPattern, string> = {
  bayer2x2: '2x2 Dither',
  'bayer4x4-25': '4x4 25% Dither',
  'bayer4x4-50': '4x4 50% Dither',
  'bayer4x4-75': '4x4 75% Dither',
};

/**
 * Bottom status bar displaying active canvas dimensions, layer name, active tool,
 * symmetry mode, hovered pixel coordinates/color, auto-save status, and hints.
 */
export function StatusBar({
  dimensions,
  activeLayerName,
  isActiveLayerVisible,
  isActiveLayerAlphaLocked,
  activeTool,
  brushSize,
  brushShape = 'square',
  customBrush = null,
  pixelPerfect,
  ditherMode,
  ditherPattern = 'bayer2x2',
  shadeMode,
  selectionShape,
  selectionCombineMode = 'replace',
  contiguous = true,
  gradientType = 'linear',
  gradientDither = 'bayer4x4',
  gradientToTransparent = false,
  shapeFillMode,
  symmetryMode,
  majorGridInterval,
  hoverPoint,
  hoveredColor,
  selection,
  saveStatusText,
  saveStatusIsError = false,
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
            {isActiveLayerAlphaLocked ? ' (Alpha Lock)' : ''}
          </span>
        </span>
        <span className="status-item">
          Tool: <span className="status-mono">{TOOL_LABELS[activeTool]}</span>
        </span>
        {activeTool === 'pencil' && customBrush ? (
          <span className="status-item">
            Stamp:{' '}
            <span className="status-mono status-accent">
              {customBrush.width}x{customBrush.height} (Esc clear)
            </span>
          </span>
        ) : (
          (activeTool === 'pencil' || activeTool === 'eraser' || activeTool === 'shade') && (
            <span className="status-item">
              Brush:{' '}
              <span className="status-mono">
                {brushSize}px {brushShape === 'circle' ? 'Circle' : 'Square'}
              </span>
            </span>
          )
        )}
        {activeTool === 'shade' && (
          <span className="status-item">
            Mode:{' '}
            <span className="status-mono status-accent">
              {shadeMode === 'darken' ? 'Darken' : 'Lighten'} (Alt: invert)
            </span>
          </span>
        )}
        {activeTool === 'pencil' && pixelPerfect && brushSize === 1 && !ditherMode && (
          <span className="status-item">
            <span className="status-mono status-accent">Pixel-Perfect</span>
          </span>
        )}
        {(activeTool === 'pencil' || activeTool === 'shade') && ditherMode && (
          <span className="status-item">
            <span className="status-mono status-accent">
              {DITHER_STATUS_LABELS[ditherPattern]}
            </span>
          </span>
        )}
        {activeTool === 'gradient' && (
          <span className="status-item">
            Mode:{' '}
            <span className="status-mono status-accent">
              {gradientType === 'radial' ? 'Radial' : 'Linear'} ·{' '}
              {gradientDither === 'bayer4x4'
                ? '4x4'
                : gradientDither === 'bayer2x2'
                  ? '2x2'
                  : 'Smooth'}{' '}
              · {gradientToTransparent ? 'FG→Clear' : 'FG→BG'}
            </span>
          </span>
        )}
        {activeTool === 'fill' && (
          <span className="status-item">
            Scope:{' '}
            <span className={`status-mono ${!contiguous ? 'status-accent' : ''}`}>
              {contiguous ? 'Contiguous' : 'Global'}
            </span>
          </span>
        )}
        {activeTool === 'select' && (
          <span className="status-item">
            Mask:{' '}
            <span className="status-mono">
              {selectionShape === 'rectangle'
                ? 'Rect'
                : selectionShape === 'ellipse'
                  ? 'Ellipse'
                  : selectionShape === 'lasso'
                    ? 'Lasso'
                    : contiguous
                      ? 'Wand (Contiguous)'
                      : 'Wand (Global)'}
              {selectionCombineMode === 'add'
                ? ' · +Add'
                : selectionCombineMode === 'subtract'
                  ? ' · -Sub'
                  : ''}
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
        {symmetryMode !== 'none' && (
          <span className="status-item">
            Mirror:{' '}
            <span className="status-mono status-accent">
              {SYMMETRY_STATUS_LABELS[symmetryMode]}
            </span>
          </span>
        )}
        {majorGridInterval > 0 && (
          <span className="status-item">
            Subgrid:{' '}
            <span className="status-mono status-accent">{majorGridInterval}px</span>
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
        {saveStatusText && (
          <span
            className={`status-save-badge ${saveStatusIsError ? 'is-error' : ''}`}
            role={saveStatusIsError ? 'alert' : 'status'}
          >
            {saveStatusText}
          </span>
        )}
        <span className="status-hints">
          {selection
            ? (() => {
                const bounds = getUnclippedSelectionBounds(selection);
                const sizeText = bounds ? `${bounds.width}x${bounds.height}` : `${selection.basePoints.length} px`;
                const angleText =
                  selection.transform && Math.round(selection.transform.angleDeg) !== 0
                    ? ` · ${Math.round(selection.transform.angleDeg)}°`
                    : '';
                return `Selected ${sizeText}${angleText} · Drag handles to Scale/Rotate · Shift+T Free Transform · Shift+K Crop · Enter apply · Esc cancel`;
              })()
            : activeTool === 'pencil' || activeTool === 'eraser' || activeTool === 'shade'
              ? 'Shift+Click Line · Right-Click Eyedropper · Space+Drag Pan · ? Help'
              : 'Right-Click Eyedropper · Space+Drag Pan · Shift+T Transform · ? Help'}
        </span>
      </div>
    </footer>
  );
}
