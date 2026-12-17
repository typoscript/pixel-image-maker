import type { EditorTheme, MajorGridInterval } from '../types';
import {
  CopyIcon,
  CutIcon,
  EyeIcon,
  EyeOffIcon,
  FolderOpenIcon,
  GridIcon,
  MoonIcon,
  OnionSkinIcon,
  PasteIcon,
  RedoIcon,
  SaveIcon,
  SidebarIcon,
  SunIcon,
  TraceIcon,
  UndoIcon,
  UploadIcon,
} from './icons';

export interface ToolbarProps {
  theme: EditorTheme;
  isSidebarCollapsed: boolean;
  canCopyCut: boolean;
  canPaste: boolean;
  showGrid: boolean;
  majorGridInterval: MajorGridInterval;
  onionSkinEnabled: boolean;
  canUseOnionSkin: boolean;
  hasReferenceOverlay: boolean;
  isReferenceOverlayVisible: boolean;
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
  canZoomIn: boolean;
  canZoomOut: boolean;
  onToggleTheme: () => void;
  onToggleSidebar: () => void;
  onToggleGrid: () => void;
  onCycleMajorGrid: () => void;
  onToggleOnionSkin: () => void;
  onOpenReferenceOverlay: () => void;
  onToggleReferenceOverlayVisibility: () => void;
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
  theme,
  isSidebarCollapsed,
  canCopyCut,
  canPaste,
  showGrid,
  majorGridInterval,
  onionSkinEnabled,
  canUseOnionSkin,
  hasReferenceOverlay,
  isReferenceOverlayVisible,
  canUndo,
  canRedo,
  zoom,
  canZoomIn,
  canZoomOut,
  onToggleTheme,
  onToggleSidebar,
  onToggleGrid,
  onCycleMajorGrid,
  onToggleOnionSkin,
  onOpenReferenceOverlay,
  onToggleReferenceOverlayVisibility,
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
          <UndoIcon />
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
          <RedoIcon />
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
          <CutIcon />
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
          <CopyIcon />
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
          <PasteIcon />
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
          <GridIcon />
          <span>Grid</span>
        </button>

        <button
          type="button"
          className={`toolbar-btn toolbar-toggle-pill ${majorGridInterval > 0 ? 'is-active' : ''}`}
          aria-pressed={majorGridInterval > 0}
          aria-label={`Major grid guide interval, currently ${majorGridInterval === 0 ? 'Off' : `${majorGridInterval}px`}`}
          title={`Major Tile Grid Guide: ${majorGridInterval === 0 ? 'Off' : `${majorGridInterval}px`} - Click or press ' to cycle (Off -> 4px -> 8px -> 16px)`}
          onClick={onCycleMajorGrid}
        >
          {majorGridInterval === 0 ? 'Sub: Off' : `${majorGridInterval}px`}
        </button>

        <button
          type="button"
          className={`toolbar-btn ${onionSkinEnabled ? 'is-active' : ''}`}
          aria-pressed={onionSkinEnabled}
          title={
            canUseOnionSkin
              ? 'Toggle Onion Skinning (Alt+O) - Shows previous tab (red) and next tab (blue) behind the active frame'
              : 'Onion Skinning (Alt+O) - Open 2 or more canvas tabs to see adjacent animation frames behind the active canvas'
          }
          onClick={onToggleOnionSkin}
        >
          <OnionSkinIcon />
          <span>Onion</span>
        </button>

        <button
          type="button"
          className={`toolbar-btn ${hasReferenceOverlay && isReferenceOverlayVisible ? 'is-active' : ''}`}
          aria-pressed={hasReferenceOverlay && isReferenceOverlayVisible}
          title={
            hasReferenceOverlay
              ? 'Configure Tracing Reference Overlay (opacity, placement, image)'
              : 'Load a semi-transparent reference image for pixel tracing'
          }
          onClick={onOpenReferenceOverlay}
        >
          <TraceIcon />
          <span>Trace</span>
        </button>

        {hasReferenceOverlay && (
          <button
            type="button"
            className={`toolbar-btn toolbar-icon-btn ${isReferenceOverlayVisible ? 'is-active' : ''}`}
            aria-pressed={isReferenceOverlayVisible}
            aria-label={
              isReferenceOverlayVisible
                ? 'Hide Tracing Reference Overlay'
                : 'Show Tracing Reference Overlay'
            }
            title={
              isReferenceOverlayVisible
                ? 'Hide Tracing Reference Overlay'
                : 'Show Tracing Reference Overlay'
            }
            onClick={onToggleReferenceOverlayVisibility}
          >
            {isReferenceOverlayVisible ? <EyeIcon /> : <EyeOffIcon />}
          </button>
        )}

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
          <FolderOpenIcon />
          <span>Open</span>
        </button>
        <button
          type="button"
          className="toolbar-btn"
          title="Save full workspace project (.pim.json) (Ctrl/Cmd+S)"
          onClick={onSaveProject}
        >
          <SaveIcon />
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
          <UploadIcon />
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
          className="toolbar-btn toolbar-icon-btn"
          title={
            theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'
          }
          aria-label={
            theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'
          }
          onClick={onToggleTheme}
        >
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </button>
        <button
          type="button"
          className={`toolbar-btn toolbar-icon-btn ${!isSidebarCollapsed ? 'is-active' : ''}`}
          aria-pressed={!isSidebarCollapsed}
          aria-label={
            isSidebarCollapsed
              ? 'Show Inspector Sidebar'
              : 'Hide Inspector Sidebar'
          }
          title={
            isSidebarCollapsed
              ? 'Show Inspector Sidebar (Ctrl/Cmd+B or \\)'
              : 'Hide Inspector Sidebar (Ctrl/Cmd+B or \\)'
          }
          onClick={onToggleSidebar}
        >
          <SidebarIcon />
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
