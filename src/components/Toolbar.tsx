export interface ToolbarProps {
  canCopyCut: boolean;
  canPaste: boolean;
  showGrid: boolean;
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
  canZoomIn: boolean;
  canZoomOut: boolean;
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

/**
 * Primary workspace header toolbar providing history (Undo/Redo), clipboard
 * (Cut/Copy/Paste), viewport controls (Grid/Zoom), project file I/O, and
 * canvas actions (Clear/Import/Export/Help).
 */
export function Toolbar({
  canCopyCut,
  canPaste,
  showGrid,
  canUndo,
  canRedo,
  zoom,
  canZoomIn,
  canZoomOut,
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

  return (
    <section className="toolbar" aria-label="Workspace Toolbar">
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
