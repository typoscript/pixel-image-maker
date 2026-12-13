import type { ReactNode } from 'react';
import { normalizeHexColor } from '../engine/colorUtils';
import { MAX_BRUSH_SIZE, MIN_BRUSH_SIZE } from '../types';
import type {
  DrawingTool,
  HexColor,
  OutlineConnectivity,
  SelectionShape,
  ShadeMode,
  ShapeFillMode,
  SymmetryMode,
  TransformAction,
} from '../types';

export interface ToolOptionsBarProps {
  activeTool: DrawingTool;
  brushSize: number;
  pixelPerfect: boolean;
  ditherMode: boolean;
  shadeMode: ShadeMode;
  shadeHueShift: boolean;
  shapeFillMode: ShapeFillMode;
  selectionShape: SelectionShape;
  symmetryMode: SymmetryMode;
  outlineColor: HexColor;
  outlineConnectivity: OutlineConnectivity;
  canApplyAutoOutline: boolean;
  canTransform: boolean;
  canAdjustColor: boolean;
  hasSelection: boolean;
  onSelectTool: (tool: DrawingTool) => void;
  onChangeBrushSize: (size: number) => void;
  onTogglePixelPerfect: () => void;
  onToggleDitherMode: () => void;
  onChangeShadeMode: (mode: ShadeMode) => void;
  onToggleShadeHueShift: () => void;
  onChangeShapeFillMode: (mode: ShapeFillMode) => void;
  onChangeSelectionShape: (shape: SelectionShape) => void;
  onCycleSymmetryMode: () => void;
  onTransform: (action: TransformAction) => void;
  onOpenAdjustColor: () => void;
  onChangeOutlineColor: (color: HexColor) => void;
  onApplyAutoOutline: () => void;
  onToggleOutlineConnectivity: () => void;
}

interface ToolDefinition {
  id: DrawingTool;
  label: string;
  shortcut: string;
  tooltip: string;
  icon: ReactNode;
}

const TOOL_DEFINITIONS: readonly ToolDefinition[] = [
  {
    id: 'pencil',
    label: 'Pen',
    shortcut: 'B',
    tooltip: 'Pen Tool (B)',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    ),
  },
  {
    id: 'eraser',
    label: 'Eraser',
    shortcut: 'E',
    tooltip: 'Eraser Tool (E)',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" />
        <path d="M22 21H7" />
        <path d="m5 11 9 9" />
      </svg>
    ),
  },
  {
    id: 'shade',
    label: 'Shade',
    shortcut: 'S',
    tooltip: 'Shading Tool (S) - Darken or Lighten opaque pixels (Hold Alt to invert)',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 3v18" />
        <path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'fill',
    label: 'Fill',
    shortcut: 'G',
    tooltip: 'Flood Fill Tool (G)',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m19 11-8-8-8.6 8.6a2 2 0 0 0 0 2.8l5.2 5.2c.8.8 2 .8 2.8 0L19 11Z" />
        <path d="m5 2 5 5" />
        <path d="M2 13h15" />
        <path d="M22 20a2 2 0 1 1-4 0c0-1.6 1.7-2.4 2-4 .3 1.6 2 2.4 2 4Z" />
      </svg>
    ),
  },
  {
    id: 'eyedropper',
    label: 'Eyedropper',
    shortcut: 'I',
    tooltip: 'Eyedropper Tool (I)',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m2 22 1-1h3l9-9" />
        <path d="M3 21v-3l9-9" />
        <path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" />
      </svg>
    ),
  },
  {
    id: 'select',
    label: 'Select',
    shortcut: 'M',
    tooltip: 'Select & Move Tool (M) - Drag to select, drag inside or use Arrow keys to move',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="3 3" aria-hidden="true">
        <rect x="4" y="4" width="16" height="16" rx="1" />
      </svg>
    ),
  },
  {
    id: 'line',
    label: 'Line',
    shortcut: 'L',
    tooltip: 'Line Tool (L) - Hold Shift to snap to 45 deg',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="5" y1="19" x2="19" y2="5" />
      </svg>
    ),
  },
  {
    id: 'rectangle',
    label: 'Rect',
    shortcut: 'R',
    tooltip: 'Rectangle Tool (R) - Hold Shift for square',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="4" y="5" width="16" height="14" rx="1" />
      </svg>
    ),
  },
  {
    id: 'ellipse',
    label: 'Ellipse',
    shortcut: 'C',
    tooltip: 'Ellipse Tool (C) - Hold Shift for circle',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <ellipse cx="12" cy="12" rx="9" ry="7" />
      </svg>
    ),
  },
];

const SYMMETRY_LABELS: Record<SymmetryMode, string> = {
  none: 'Off',
  horizontal: 'H',
  vertical: 'V',
  both: '4-Way',
};

const SYMMETRY_DESCRIPTIONS: Record<SymmetryMode, string> = {
  none: 'Off',
  horizontal: 'Horizontal (Left/Right)',
  vertical: 'Vertical (Top/Bottom)',
  both: '4-Way Quadrant',
};

/**
 * Secondary pixel-editing toolbar placed below the app header.
 * Groups drawing & shape tools, contextual sub-options (selection mask / shape fill),
 * mirror symmetry, flip/rotate transforms, and auto-outline controls.
 */
export function ToolOptionsBar({
  activeTool,
  brushSize,
  pixelPerfect,
  ditherMode,
  shadeMode,
  shadeHueShift,
  shapeFillMode,
  selectionShape,
  symmetryMode,
  outlineColor,
  outlineConnectivity,
  canApplyAutoOutline,
  canTransform,
  canAdjustColor,
  hasSelection,
  onSelectTool,
  onChangeBrushSize,
  onTogglePixelPerfect,
  onToggleDitherMode,
  onChangeShadeMode,
  onToggleShadeHueShift,
  onChangeShapeFillMode,
  onChangeSelectionShape,
  onCycleSymmetryMode,
  onTransform,
  onOpenAdjustColor,
  onChangeOutlineColor,
  onApplyAutoOutline,
  onToggleOutlineConnectivity,
}: ToolOptionsBarProps) {
  const showBrushOptions =
    activeTool === 'pencil' || activeTool === 'eraser' || activeTool === 'shade';
  const showShapeFillOptions =
    activeTool === 'rectangle' || activeTool === 'ellipse';
  const isPixelPerfectActive =
    activeTool === 'pencil' && pixelPerfect && brushSize === 1 && !ditherMode;

  return (
    <section className="tool-options-bar" aria-label="Drawing Tools and Options">
      <div className="tool-options-left">
        <div className="toolbar-group" role="group" aria-label="Drawing Tools">
          {TOOL_DEFINITIONS.map((tool) => {
            const isActive = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                className={`toolbar-btn ${isActive ? 'is-active' : ''}`}
                aria-pressed={isActive}
                title={tool.tooltip}
                onClick={() => onSelectTool(tool.id)}
              >
                {tool.icon}
                <span>{tool.label}</span>
                <kbd className="toolbar-kbd">{tool.shortcut}</kbd>
              </button>
            );
          })}
        </div>

        {showBrushOptions && (
          <div className="toolbar-group" role="group" aria-label="Brush Options">
            <button
              type="button"
              className="toolbar-btn toolbar-icon-btn"
              disabled={brushSize <= MIN_BRUSH_SIZE}
              title="Decrease Brush Size (,)"
              aria-label="Decrease Brush Size"
              onClick={() => onChangeBrushSize(brushSize - 1)}
            >
              -
            </button>
            <span
              className="brush-size-readout"
              title="Brush Size (1-8 px) - Use , / . keys to adjust"
            >
              {brushSize}px
            </span>
            <button
              type="button"
              className="toolbar-btn toolbar-icon-btn"
              disabled={brushSize >= MAX_BRUSH_SIZE}
              title="Increase Brush Size (.)"
              aria-label="Increase Brush Size"
              onClick={() => onChangeBrushSize(brushSize + 1)}
            >
              +
            </button>
            {activeTool === 'pencil' && (
              <>
                <button
                  type="button"
                  className={`toolbar-btn ${isPixelPerfectActive ? 'is-active' : ''}`}
                  aria-pressed={isPixelPerfectActive}
                  title="Pixel-Perfect Mode (P) - Removes L-shaped corner doubles on 1px diagonal strokes"
                  onClick={onTogglePixelPerfect}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <rect x="3" y="17" width="4" height="4" rx="0.5" />
                    <rect x="7" y="13" width="4" height="4" rx="0.5" />
                    <rect x="11" y="9" width="4" height="4" rx="0.5" />
                    <rect x="15" y="5" width="4" height="4" rx="0.5" />
                  </svg>
                  <span>Pixel-Perfect</span>
                  <kbd className="toolbar-kbd">P</kbd>
                </button>
                <button
                  type="button"
                  className={`toolbar-btn ${ditherMode ? 'is-active' : ''}`}
                  aria-pressed={ditherMode}
                  title="2x2 Dither Mode (D) - Paints a 50% checkerboard pattern for smooth pixel gradients"
                  onClick={onToggleDitherMode}
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <rect x="2" y="2" width="3" height="3" />
                    <rect x="8" y="2" width="3" height="3" />
                    <rect x="5" y="5" width="3" height="3" />
                    <rect x="11" y="5" width="3" height="3" />
                    <rect x="2" y="8" width="3" height="3" />
                    <rect x="8" y="8" width="3" height="3" />
                    <rect x="5" y="11" width="3" height="3" />
                    <rect x="11" y="11" width="3" height="3" />
                  </svg>
                  <span>Dither</span>
                  <kbd className="toolbar-kbd">D</kbd>
                </button>
              </>
            )}
            {activeTool === 'shade' && (
              <>
                <button
                  type="button"
                  className={`toolbar-btn ${shadeMode === 'darken' ? 'is-active' : ''}`}
                  aria-pressed={shadeMode === 'darken'}
                  title="Darken pixels for shadows (Hold Alt while dragging to Lighten)"
                  onClick={() => onChangeShadeMode('darken')}
                >
                  <span>Darken</span>
                </button>
                <button
                  type="button"
                  className={`toolbar-btn ${shadeMode === 'lighten' ? 'is-active' : ''}`}
                  aria-pressed={shadeMode === 'lighten'}
                  title="Lighten pixels for highlights (Hold Alt while dragging to Darken)"
                  onClick={() => onChangeShadeMode('lighten')}
                >
                  <span>Lighten</span>
                </button>
                <button
                  type="button"
                  className={`toolbar-btn ${shadeHueShift ? 'is-active' : ''}`}
                  aria-pressed={shadeHueShift}
                  title="Hue Shift - Shifts highlights warmer toward yellow and shadows cooler toward indigo"
                  onClick={onToggleShadeHueShift}
                >
                  <span>Hue Shift</span>
                </button>
                <button
                  type="button"
                  className={`toolbar-btn ${ditherMode ? 'is-active' : ''}`}
                  aria-pressed={ditherMode}
                  title="2x2 Dither Mode (D) - Shades in a 50% checkerboard pattern"
                  onClick={onToggleDitherMode}
                >
                  <span>Dither</span>
                  <kbd className="toolbar-kbd">D</kbd>
                </button>
              </>
            )}
          </div>
        )}

        {activeTool === 'select' && (
          <div
            className="toolbar-group"
            role="group"
            aria-label="Selection Shape"
            title="Choose Rectangular, Elliptical, or Magic Wand selection mask"
          >
            <button
              type="button"
              className={`toolbar-btn ${selectionShape === 'rectangle' ? 'is-active' : ''}`}
              aria-pressed={selectionShape === 'rectangle'}
              title="Rectangular selection (Hold Shift for square)"
              onClick={() => onChangeSelectionShape('rectangle')}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3 2.5" aria-hidden="true">
                <rect x="4" y="5" width="16" height="14" rx="1" />
              </svg>
              <span>Rect</span>
            </button>
            <button
              type="button"
              className={`toolbar-btn ${selectionShape === 'ellipse' ? 'is-active' : ''}`}
              aria-pressed={selectionShape === 'ellipse'}
              title="Elliptical selection (Hold Shift for circle)"
              onClick={() => onChangeSelectionShape('ellipse')}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3 2.5" aria-hidden="true">
                <ellipse cx="12" cy="12" rx="9" ry="7" />
              </svg>
              <span>Ellipse</span>
            </button>
            <button
              type="button"
              className={`toolbar-btn ${selectionShape === 'wand' ? 'is-active' : ''}`}
              aria-pressed={selectionShape === 'wand'}
              title="Magic Wand selection - Click a color region (Shift+Click selects entire connected shape)"
              onClick={() => onChangeSelectionShape('wand')}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m15 4-1 1" />
                <path d="m19 8 1-1" />
                <path d="M5 19 15 9" />
                <path d="M12 2v2" />
                <path d="M22 12h-2" />
                <path d="m18 14 2 2" />
                <path d="m10 6-2-2" />
              </svg>
              <span>Wand</span>
            </button>
          </div>
        )}

        {showShapeFillOptions && (
          <div
            className="toolbar-group"
            role="group"
            aria-label="Shape Fill Mode"
            title="Choose Outline or Filled mode for Rectangle and Ellipse tools"
          >
            <button
              type="button"
              className={`toolbar-btn ${shapeFillMode === 'outline' ? 'is-active' : ''}`}
              aria-pressed={shapeFillMode === 'outline'}
              title="Draw shape outline only"
              onClick={() => onChangeShapeFillMode('outline')}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <rect x="4" y="4" width="16" height="16" rx="1" />
              </svg>
              <span>Outline</span>
            </button>
            <button
              type="button"
              className={`toolbar-btn ${shapeFillMode === 'filled' ? 'is-active' : ''}`}
              aria-pressed={shapeFillMode === 'filled'}
              title="Draw solid filled shape"
              onClick={() => onChangeShapeFillMode('filled')}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <rect x="4" y="4" width="16" height="16" rx="2" />
              </svg>
              <span>Filled</span>
            </button>
          </div>
        )}
      </div>

      <div className="tool-options-right">
        <div className="toolbar-group" role="group" aria-label="Mirror Symmetry">
          <button
            type="button"
            className={`toolbar-btn ${symmetryMode !== 'none' ? 'is-active' : ''}`}
            aria-pressed={symmetryMode !== 'none'}
            title={`Mirror Symmetry: ${SYMMETRY_DESCRIPTIONS[symmetryMode]} - Click or press X to cycle (Off -> H -> V -> 4-Way)`}
            onClick={onCycleSymmetryMode}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="12" y1="3" x2="12" y2="21" strokeDasharray="3 2.5" />
              <polygon points="9 7 4 12 9 17 9 7" />
              <polygon points="15 7 20 12 15 17 15 7" />
            </svg>
            <span>Mirror: {SYMMETRY_LABELS[symmetryMode]}</span>
            <kbd className="toolbar-kbd">X</kbd>
          </button>
        </div>

        <div className="toolbar-group" role="group" aria-label="Transform">
          <button
            type="button"
            className="toolbar-btn toolbar-icon-btn"
            disabled={!canTransform}
            title={`Flip ${hasSelection ? 'Selection' : 'Active Layer'} Horizontally (Shift+H)`}
            aria-label="Flip Horizontal"
            onClick={() => onTransform('flip-h')}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="12" y1="3" x2="12" y2="21" strokeDasharray="3 2.5" />
              <polygon points="8 7 3 12 8 17 8 7" fill="currentColor" />
              <polygon points="16 7 21 12 16 17 16 7" />
            </svg>
          </button>
          <button
            type="button"
            className="toolbar-btn toolbar-icon-btn"
            disabled={!canTransform}
            title={`Flip ${hasSelection ? 'Selection' : 'Active Layer'} Vertically (Shift+V)`}
            aria-label="Flip Vertical"
            onClick={() => onTransform('flip-v')}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="3" y1="12" x2="21" y2="12" strokeDasharray="3 2.5" />
              <polygon points="7 8 12 3 17 8 7 8" fill="currentColor" />
              <polygon points="7 16 12 21 17 16 7 16" />
            </svg>
          </button>
          <button
            type="button"
            className="toolbar-btn toolbar-icon-btn"
            disabled={!canTransform}
            title={`Rotate ${hasSelection ? 'Selection' : 'Active Layer'} 90° Counter-Clockwise (Shift+L)`}
            aria-label="Rotate 90 Degrees Counter-Clockwise"
            onClick={() => onTransform('rotate-ccw')}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>
          <button
            type="button"
            className="toolbar-btn toolbar-icon-btn"
            disabled={!canTransform}
            title={`Rotate ${hasSelection ? 'Selection' : 'Active Layer'} 90° Clockwise (Shift+R)`}
            aria-label="Rotate 90 Degrees Clockwise"
            onClick={() => onTransform('rotate-cw')}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
              <path d="M21 3v5h-5" />
            </svg>
          </button>
        </div>

        <div className="toolbar-group" role="group" aria-label="Color Adjustment">
          <button
            type="button"
            className="toolbar-btn"
            disabled={!canAdjustColor}
            title={`Adjust Hue / Saturation / Lightness for ${hasSelection ? 'Selection' : 'Active Layer'} (Ctrl/Cmd+U)`}
            onClick={onOpenAdjustColor}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor" />
            </svg>
            <span>HSL</span>
          </button>
        </div>

        <div className="toolbar-group" role="group" aria-label="Auto Outline">
          <button
            type="button"
            className="toolbar-btn"
            disabled={!canApplyAutoOutline}
            title={`Add 1px Auto Outline in ${outlineColor.toUpperCase()} around selection or active layer (O)`}
            onClick={onApplyAutoOutline}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <rect x="7" y="7" width="10" height="10" rx="1" fill="currentColor" />
            </svg>
            <span>Auto Outline</span>
            <kbd className="toolbar-kbd">O</kbd>
          </button>

          <label
            className={`toolbar-color-btn ${!canApplyAutoOutline ? 'is-disabled' : ''}`.trim()}
            title={`Outline Color (${outlineColor.toUpperCase()}) - Click to change`}
          >
            <span
              className="toolbar-color-swatch"
              style={{ backgroundColor: outlineColor }}
              aria-hidden="true"
            />
            <svg
              className="toolbar-color-caret"
              width="10"
              height="10"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
            <input
              type="color"
              className="native-color-input"
              value={outlineColor}
              disabled={!canApplyAutoOutline}
              aria-label="Auto Outline Color"
              onChange={(event) => {
                const normalized = normalizeHexColor(event.target.value);
                if (normalized) {
                  onChangeOutlineColor(normalized);
                }
              }}
            />
          </label>

          <button
            type="button"
            className="toolbar-btn toolbar-toggle-pill"
            disabled={!canApplyAutoOutline}
            title={
              outlineConnectivity === '4-way'
                ? 'Outline mode: 4-Way (crisp cardinal edges) - Click to switch to 8-Way'
                : 'Outline mode: 8-Way (includes diagonal corners) - Click to switch to 4-Way'
            }
            aria-label={`Toggle auto outline connectivity, currently ${outlineConnectivity}`}
            onClick={onToggleOutlineConnectivity}
          >
            {outlineConnectivity === '4-way' ? '4-Way' : '8-Way'}
          </button>
        </div>
      </div>
    </section>
  );
}
