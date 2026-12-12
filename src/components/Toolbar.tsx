import type { ReactNode } from 'react';
import type { DrawingTool } from '../types';

export interface ToolbarProps {
  activeTool: DrawingTool;
  showGrid: boolean;
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
  canZoomIn: boolean;
  canZoomOut: boolean;
  onSelectTool: (tool: DrawingTool) => void;
  onToggleGrid: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onClear: () => void;
  onOpenImport: () => void;
  onOpenExport: () => void;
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
];

/**
 * Primary editor toolbar providing drawing tools, undo/redo, grid toggle, zoom, clear, and export.
 */
export function Toolbar({
  activeTool,
  showGrid,
  canUndo,
  canRedo,
  zoom,
  canZoomIn,
  canZoomOut,
  onSelectTool,
  onToggleGrid,
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onClear,
  onOpenImport,
  onOpenExport,
}: ToolbarProps) {
  const zoomPercent = Math.round(zoom * 100);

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

      <div className="toolbar-group" role="group" aria-label="Canvas Actions">
        <button
          type="button"
          className="toolbar-btn is-danger"
          title="Clear Entire Canvas"
          onClick={onClear}
        >
          Clear
        </button>
        <button
          type="button"
          className="toolbar-btn"
          title="Import Image (PNG, JPG, WebP, GIF, SVG)"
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
          title="Export as PNG or SVG"
          onClick={onOpenExport}
        >
          Export
        </button>
      </div>
    </section>
  );
}
