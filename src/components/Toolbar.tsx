import type { ReactNode } from 'react';
import { normalizeHexColor } from '../engine/colorUtils';
import type {
  DrawingTool,
  HexColor,
  OutlineConnectivity,
  SelectionShape,
  ShapeFillMode,
  SymmetryMode,
  TransformAction,
} from '../types';

export interface ToolbarProps {
  activeTool: DrawingTool;
  shapeFillMode: ShapeFillMode;
  selectionShape: SelectionShape;
  symmetryMode: SymmetryMode;
  outlineColor: HexColor;
  outlineConnectivity: OutlineConnectivity;
  canApplyAutoOutline: boolean;
  canTransform: boolean;
  hasSelection: boolean;
  canCopyCut: boolean;
  canPaste: boolean;
  showGrid: boolean;
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
  canZoomIn: boolean;
  canZoomOut: boolean;
  onSelectTool: (tool: DrawingTool) => void;
  onChangeShapeFillMode: (mode: ShapeFillMode) => void;
  onChangeSelectionShape: (shape: SelectionShape) => void;
  onCycleSymmetryMode: () => void;
  onChangeOutlineColor: (color: HexColor) => void;
  onApplyAutoOutline: () => void;
  onToggleOutlineConnectivity: () => void;
  onTransform: (action: TransformAction) => void;
  onToggleGrid: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onClear: () => void;
  onOpenProject: () => void;
  onSaveProject: () => void;
  onOpenImport: () => void;
  onOpenExport: () => void;
  onOpenHelp: () => void;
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

/**
 * Primary editor toolbar providing drawing and shape tools, outline/filled mode,
 * undo/redo, grid toggle, zoom, clear, import, and export.
 */
export function Toolbar({
  activeTool,
  shapeFillMode,
  selectionShape,
  symmetryMode,
  outlineColor,
  outlineConnectivity,
  canApplyAutoOutline,
  canTransform,
  hasSelection,
  canCopyCut,
  canPaste,
  showGrid,
  canUndo,
  canRedo,
  zoom,
  canZoomIn,
  canZoomOut,
  onSelectTool,
  onChangeShapeFillMode,
  onChangeSelectionShape,
  onCycleSymmetryMode,
  onChangeOutlineColor,
  onApplyAutoOutline,
  onToggleOutlineConnectivity,
  onTransform,
  onToggleGrid,
  onUndo,
  onRedo,
  onCut,
  onCopy,
  onPaste,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onClear,
  onOpenProject,
  onSaveProject,
  onOpenImport,
  onOpenExport,
  onOpenHelp,
}: ToolbarProps) {
  const zoomPercent = Math.round(zoom * 100);
  const isFillModeRelevant = activeTool === 'rectangle' || activeTool === 'ellipse';
  const symmetryLabels: Record<SymmetryMode, string> = {
    none: 'Off',
    horizontal: 'H',
    vertical: 'V',
    both: '4-Way',
  };
  const symmetryDescriptions: Record<SymmetryMode, string> = {
    none: 'Off',
    horizontal: 'Horizontal (Left/Right)',
    vertical: 'Vertical (Top/Bottom)',
    both: '4-Way Quadrant',
  };

  return (
    <section className="toolbar" aria-label="Editor Toolbar">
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

      {activeTool === 'select' ? (
        <div
          className="toolbar-group"
          role="group"
          aria-label="Selection Shape"
          title="Choose Rectangular or Elliptical selection mask"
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
      ) : (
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
            title={
              isFillModeRelevant
                ? 'Draw shape outline only'
                : 'Outline mode (applies to Rectangle and Ellipse tools)'
            }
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
            title={
              isFillModeRelevant
                ? 'Draw solid filled shape'
                : 'Filled mode (applies to Rectangle and Ellipse tools)'
            }
            onClick={() => onChangeShapeFillMode('filled')}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="4" y="4" width="16" height="16" rx="2" />
            </svg>
            <span>Filled</span>
          </button>
        </div>
      )}

      <div className="toolbar-group" role="group" aria-label="History">
        <button
          type="button"
          className="toolbar-btn"
          disabled={!canUndo}
          title="Undo (Ctrl/Cmd+Z)"
          aria-label="Undo"
          onClick={onUndo}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 7v6h6" />
            <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
          </svg>
          <span>Undo</span>
        </button>
        <button
          type="button"
          className="toolbar-btn"
          disabled={!canRedo}
          title="Redo (Ctrl/Cmd+Y)"
          aria-label="Redo"
          onClick={onRedo}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 7v6h-6" />
            <path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7" />
          </svg>
          <span>Redo</span>
        </button>
      </div>

      <div className="toolbar-group" role="group" aria-label="Clipboard">
        <button
          type="button"
          className="toolbar-btn"
          disabled={!canCopyCut}
          title="Cut selection or active layer (Ctrl/Cmd+X)"
          aria-label="Cut"
          onClick={onCut}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="6" cy="6" r="3" />
            <circle cx="6" cy="18" r="3" />
            <line x1="20" y1="4" x2="8.12" y2="15.88" />
            <line x1="14.47" y1="14.48" x2="20" y2="20" />
            <line x1="8.12" y1="8.12" x2="12" y2="12" />
          </svg>
          <span>Cut</span>
        </button>
        <button
          type="button"
          className="toolbar-btn"
          disabled={!canCopyCut}
          title="Copy selection or active layer (Ctrl/Cmd+C)"
          aria-label="Copy"
          onClick={onCopy}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
          <span>Copy</span>
        </button>
        <button
          type="button"
          className="toolbar-btn"
          disabled={!canPaste}
          title="Paste pixels as floating selection (Ctrl/Cmd+V - also pastes external images)"
          aria-label="Paste"
          onClick={onPaste}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
            <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
          </svg>
          <span>Paste</span>
        </button>
      </div>

      <div className="toolbar-group" role="group" aria-label="Canvas View">
        <button
          type="button"
          className={`toolbar-btn ${showGrid ? 'is-active' : ''}`}
          aria-pressed={showGrid}
          title="Toggle Grid Lines"
          onClick={onToggleGrid}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <path d="M3 9h18" />
            <path d="M3 15h18" />
            <path d="M9 3v18" />
            <path d="M15 3v18" />
          </svg>
          <span>Grid</span>
        </button>

        <button
          type="button"
          className={`toolbar-btn ${symmetryMode !== 'none' ? 'is-active' : ''}`}
          aria-pressed={symmetryMode !== 'none'}
          title={`Mirror Symmetry: ${symmetryDescriptions[symmetryMode]} - Click or press X to cycle (Off -> H -> V -> 4-Way)`}
          onClick={onCycleSymmetryMode}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="12" y1="3" x2="12" y2="21" strokeDasharray="3 2.5" />
            <polygon points="9 7 4 12 9 17 9 7" />
            <polygon points="15 7 20 12 15 17 15 7" />
          </svg>
          <span>Mirror: {symmetryLabels[symmetryMode]}</span>
          <kbd className="toolbar-kbd">X</kbd>
        </button>

        <button
          type="button"
          className="toolbar-btn"
          disabled={!canZoomOut}
          title="Zoom Out (Ctrl/Cmd+-)"
          aria-label="Zoom Out"
          onClick={onZoomOut}
        >
          -
        </button>
        <button
          type="button"
          className="toolbar-btn zoom-readout"
          title="Reset Zoom to 100% (Ctrl/Cmd+0)"
          aria-label="Reset Zoom"
          onClick={onZoomReset}
        >
          {zoomPercent}%
        </button>
        <button
          type="button"
          className="toolbar-btn"
          disabled={!canZoomIn}
          title="Zoom In (Ctrl/Cmd++)"
          aria-label="Zoom In"
          onClick={onZoomIn}
        >
          +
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

      <div className="toolbar-group" role="group" aria-label="Project Files">
        <button
          type="button"
          className="toolbar-btn"
          title="Open saved project file (.pim.json)"
          onClick={onOpenProject}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
          </svg>
          <span>Open</span>
        </button>
        <button
          type="button"
          className="toolbar-btn"
          title="Save full workspace project (.pim.json) (Ctrl/Cmd+S)"
          onClick={onSaveProject}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
            <polyline points="17 21 17 13 7 13 7 21" />
            <polyline points="7 3 7 8 15 8" />
          </svg>
          <span>Save</span>
        </button>
      </div>

      <div className="toolbar-group" role="group" aria-label="Canvas Actions">
        <button
          type="button"
          className="toolbar-btn is-danger"
          title="Clear Active Layer"
          onClick={onClear}
        >
          Clear
        </button>
        <button
          type="button"
          className="toolbar-btn"
          title="Import Image (PNG, JPG, WebP, GIF, SVG, ICO, AVIF)"
          onClick={onOpenImport}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
          <span>Import</span>
        </button>
        <button
          type="button"
          className="toolbar-btn is-primary"
          title="Export as PNG, SVG, WebP, JPG, or ICO"
          onClick={onOpenExport}
        >
          Export
        </button>
        <button
          type="button"
          className="toolbar-btn toolbar-help-btn"
          title="Help & Keyboard Shortcuts (?)"
          aria-label="Help and Keyboard Shortcuts"
          onClick={onOpenHelp}
        >
          ?
        </button>
      </div>
    </section>
  );
}
