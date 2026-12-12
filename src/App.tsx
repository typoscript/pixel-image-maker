import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExportModal } from './components/ExportModal';
import { ImportModal } from './components/ImportModal';
import { PalettePanel } from './components/PalettePanel';
import { PixelCanvas } from './components/PixelCanvas';
import { SizeSelector } from './components/SizeSelector';
import { Toolbar } from './components/Toolbar';
import {
  canRedo,
  canUndo,
  createHistoryState,
  pushHistorySnapshot,
  redoHistory,
  undoHistory,
} from './engine/history';
import {
  clearPixelBuffer,
  createPixelBuffer,
  getPixel,
  resizePixelBuffer,
} from './engine/pixelBuffer';
import type {
  DrawingTool,
  GridDimensions,
  GridPoint,
  HexColor,
  PixelBuffer,
  ResizeAnchor,
  ShapeFillMode,
} from './types';

const DEFAULT_SWATCHES: readonly HexColor[] = [
  '#000000',
  '#1f2937',
  '#4b5563',
  '#9ca3af',
  '#d1d5db',
  '#ffffff',
  '#7f1d1d',
  '#dc2626',
  '#ef4444',
  '#f97316',
  '#f59e0b',
  '#eab308',
  '#84cc16',
  '#22c55e',
  '#10b981',
  '#14b8a6',
  '#06b6d4',
  '#0ea5e9',
  '#3b82f6',
  '#2563eb',
  '#4f46e5',
  '#7c3aed',
  '#a855f7',
  '#d946ef',
  '#ec4899',
  '#f43f5e',
  '#78350f',
  '#b45309',
  '#d97706',
  '#fcd34d',
  '#fed7aa',
  '#fbcfe8',
];

const ZOOM_STEPS: readonly number[] = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
const DEFAULT_ZOOM_INDEX = 3; // 100%

const TOOL_LABELS: Record<DrawingTool, string> = {
  pencil: 'Pen',
  eraser: 'Eraser',
  fill: 'Fill',
  eyedropper: 'Eyedropper',
  line: 'Line',
  rectangle: 'Rectangle',
  ellipse: 'Ellipse',
};

function computeBasePixelScale(width: number, height: number): number {
  const longestSide = Math.max(width, height);
  return Math.max(4, Math.min(40, Math.floor(512 / longestSide)));
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName.toLowerCase();
  return (
    tagName === 'input' ||
    tagName === 'textarea' ||
    tagName === 'select' ||
    target.isContentEditable
  );
}

export function App() {
  const [history, setHistory] = useState(() =>
    createHistoryState(createPixelBuffer(16, 16)),
  );
  const [activeTool, setActiveTool] = useState<DrawingTool>('pencil');
  const [shapeFillMode, setShapeFillMode] = useState<ShapeFillMode>('outline');
  const [activeColor, setActiveColor] = useState<HexColor>('#6366f1');
  const [customSwatches, setCustomSwatches] = useState<HexColor[]>([]);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [zoomIndex, setZoomIndex] = useState<number>(DEFAULT_ZOOM_INDEX);
  const [hoverPoint, setHoverPoint] = useState<GridPoint | null>(null);
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);

  const currentBuffer = history.present;
  const zoom = ZOOM_STEPS[zoomIndex] ?? 1;
  const basePixelScale = useMemo(
    () => computeBasePixelScale(currentBuffer.width, currentBuffer.height),
    [currentBuffer.width, currentBuffer.height],
  );

  const handleCommitBuffer = useCallback((nextBuffer: PixelBuffer) => {
    setHistory((prev) => pushHistorySnapshot(prev, nextBuffer));
  }, []);

  const handleImportBuffer = useCallback((importedBuffer: PixelBuffer) => {
    setHistory((prev) => pushHistorySnapshot(prev, importedBuffer));
    setZoomIndex(DEFAULT_ZOOM_INDEX);
    setHoverPoint(null);
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((prev) => undoHistory(prev));
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((prev) => redoHistory(prev));
  }, []);

  const handleClear = useCallback(() => {
    setHistory((prev) => pushHistorySnapshot(prev, clearPixelBuffer(prev.present)));
  }, []);

  const handleChangeDimensions = useCallback(
    (dimensions: GridDimensions, anchor: ResizeAnchor) => {
      setHistory((prev) => {
        const resized = resizePixelBuffer(prev.present, dimensions, anchor);
        return pushHistorySnapshot(prev, resized);
      });
      setZoomIndex(DEFAULT_ZOOM_INDEX);
      setHoverPoint(null);
    },
    [],
  );

  const handleZoomIn = useCallback(() => {
    setZoomIndex((prev) => Math.min(ZOOM_STEPS.length - 1, prev + 1));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoomIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const handleZoomReset = useCallback(() => {
    setZoomIndex(DEFAULT_ZOOM_INDEX);
  }, []);

  const handlePickColor = useCallback((color: HexColor) => {
    setActiveColor(color);
  }, []);

  const handleAddSwatch = useCallback((color: HexColor) => {
    setCustomSwatches((prev) => {
      const normalized = color.toLowerCase() as HexColor;
      if (prev.includes(normalized)) {
        return prev;
      }
      return [...prev, normalized];
    });
  }, []);

  // Global keyboard shortcuts: Undo/Redo, Canvas Zoom (Ctrl/Cmd + +/-/0), and Tools (B/E/G/I).
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (isImportOpen || isExportOpen || isEditableTarget(event.target)) {
        return;
      }

      const key = event.key.toLowerCase();
      const hasPrimaryModifier = event.ctrlKey || event.metaKey;

      if (hasPrimaryModifier) {
        if (key === 'z' && !event.shiftKey) {
          event.preventDefault();
          handleUndo();
          return;
        }
        if (key === 'y' || (key === 'z' && event.shiftKey)) {
          event.preventDefault();
          handleRedo();
          return;
        }
        if (
          event.key === '+' ||
          event.key === '=' ||
          event.code === 'Equal' ||
          event.code === 'NumpadAdd'
        ) {
          event.preventDefault();
          handleZoomIn();
          return;
        }
        if (
          event.key === '-' ||
          event.key === '_' ||
          event.code === 'Minus' ||
          event.code === 'NumpadSubtract'
        ) {
          event.preventDefault();
          handleZoomOut();
          return;
        }
        if (
          event.key === '0' ||
          event.code === 'Digit0' ||
          event.code === 'Numpad0'
        ) {
          event.preventDefault();
          handleZoomReset();
          return;
        }
        return;
      }

      if (event.altKey) {
        return;
      }

      switch (key) {
        case 'b':
          event.preventDefault();
          setActiveTool('pencil');
          break;
        case 'e':
          event.preventDefault();
          setActiveTool('eraser');
          break;
        case 'g':
          event.preventDefault();
          setActiveTool('fill');
          break;
        case 'i':
          event.preventDefault();
          setActiveTool('eyedropper');
          break;
        case 'l':
          event.preventDefault();
          setActiveTool('line');
          break;
        case 'r':
          event.preventDefault();
          setActiveTool('rectangle');
          break;
        case 'c':
          event.preventDefault();
          setActiveTool('ellipse');
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isImportOpen,
    isExportOpen,
    handleUndo,
    handleRedo,
    handleZoomIn,
    handleZoomOut,
    handleZoomReset,
  ]);

  const hoveredColor = hoverPoint
    ? getPixel(currentBuffer, hoverPoint.x, hoverPoint.y)
    : null;

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-brand">
          <div className="app-brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
          <div>
            <h1 className="app-title">Pixel Image Maker</h1>
            <p className="app-subtitle">Crisp Pixel Art &amp; Icon Editor</p>
          </div>
        </div>

        <Toolbar
          activeTool={activeTool}
          shapeFillMode={shapeFillMode}
          showGrid={showGrid}
          canUndo={canUndo(history)}
          canRedo={canRedo(history)}
          zoom={zoom}
          canZoomIn={zoomIndex < ZOOM_STEPS.length - 1}
          canZoomOut={zoomIndex > 0}
          onSelectTool={setActiveTool}
          onChangeShapeFillMode={setShapeFillMode}
          onToggleGrid={() => setShowGrid((prev) => !prev)}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onZoomReset={handleZoomReset}
          onClear={handleClear}
          onOpenImport={() => setIsImportOpen(true)}
          onOpenExport={() => setIsExportOpen(true)}
        />
      </header>

      <div className="app-workspace">
        <div className="app-sidebar">
          <SizeSelector
            dimensions={{ width: currentBuffer.width, height: currentBuffer.height }}
            onChangeDimensions={handleChangeDimensions}
          />
          <PalettePanel
            activeColor={activeColor}
            swatches={DEFAULT_SWATCHES}
            customSwatches={customSwatches}
            onSelectColor={setActiveColor}
            onAddSwatch={handleAddSwatch}
          />
        </div>

        <main className="canvas-stage-column">
          <PixelCanvas
            buffer={currentBuffer}
            activeTool={activeTool}
            shapeFillMode={shapeFillMode}
            activeColor={activeColor}
            showGrid={showGrid}
            pixelScale={basePixelScale}
            zoom={zoom}
            onCommitBuffer={handleCommitBuffer}
            onPickColor={handlePickColor}
            onHoverPoint={setHoverPoint}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
          />

          <footer className="status-bar" aria-label="Editor Status">
            <div className="status-group">
              <span className="status-item">
                Canvas:{' '}
                <span className="status-mono">
                  {currentBuffer.width}x{currentBuffer.height}
                </span>
              </span>
              <span className="status-item">
                Tool: <span className="status-mono">{TOOL_LABELS[activeTool]}</span>
              </span>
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
                Shortcuts: B Pen · E Eraser · G Fill · I Eyedropper · L Line · R Rect · C Ellipse (Shift: Square/Circle)
              </span>
            </div>
          </footer>
        </main>
      </div>

      <ImportModal
        isOpen={isImportOpen}
        currentDimensions={{ width: currentBuffer.width, height: currentBuffer.height }}
        onClose={() => setIsImportOpen(false)}
        onImport={handleImportBuffer}
      />

      <ExportModal
        isOpen={isExportOpen}
        buffer={currentBuffer}
        onClose={() => setIsExportOpen(false)}
      />
    </div>
  );
}

export default App;
