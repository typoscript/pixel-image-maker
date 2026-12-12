import { useCallback, useMemo, useState } from 'react';
import { ExportModal } from './components/ExportModal';
import { ImportModal } from './components/ImportModal';
import { PalettePanel } from './components/PalettePanel';
import { PixelCanvas } from './components/PixelCanvas';
import { SizeSelector } from './components/SizeSelector';
import { Toolbar } from './components/Toolbar';
import {
  DEFAULT_SWATCHES,
  DEFAULT_ZOOM_INDEX,
  TOOL_LABELS,
  ZOOM_STEPS,
  computeBasePixelScale,
} from './constants/editor';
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
import { useEditorShortcuts } from './hooks/useEditorShortcuts';
import { useFavoriteColors } from './hooks/useFavoriteColors';
import type {
  DrawingTool,
  GridDimensions,
  GridPoint,
  HexColor,
  PixelBuffer,
  ResizeAnchor,
  ShapeFillMode,
} from './types';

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

  const {
    favoriteColors,
    lastSavedSlot: lastSavedFavoriteSlot,
    selectFavorite: handleSelectFavorite,
    saveFavorite: handleSaveFavorite,
  } = useFavoriteColors(activeColor, setActiveColor);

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

  const handleAddSwatch = useCallback((color: HexColor) => {
    setCustomSwatches((prev) => {
      const normalized = color.toLowerCase() as HexColor;
      if (prev.includes(normalized)) {
        return prev;
      }
      return [...prev, normalized];
    });
  }, []);

  useEditorShortcuts({
    disabled: isImportOpen || isExportOpen,
    onUndo: handleUndo,
    onRedo: handleRedo,
    onZoomIn: handleZoomIn,
    onZoomOut: handleZoomOut,
    onZoomReset: handleZoomReset,
    onSelectTool: setActiveTool,
    onSelectFavorite: handleSelectFavorite,
    onSaveFavorite: handleSaveFavorite,
  });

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
            onPickColor={setActiveColor}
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
                Shortcuts: B/E/G/I/L/R/C Tools · 1-9 Favorite Colors (Shift+1-9 Save)
              </span>
            </div>
          </footer>
        </main>

        <div className="app-sidebar">
          <SizeSelector
            dimensions={{ width: currentBuffer.width, height: currentBuffer.height }}
            onChangeDimensions={handleChangeDimensions}
          />
          <PalettePanel
            activeColor={activeColor}
            favoriteColors={favoriteColors}
            lastSavedFavoriteSlot={lastSavedFavoriteSlot}
            swatches={DEFAULT_SWATCHES}
            customSwatches={customSwatches}
            onSelectColor={setActiveColor}
            onSelectFavorite={handleSelectFavorite}
            onSaveFavorite={handleSaveFavorite}
            onAddSwatch={handleAddSwatch}
          />
        </div>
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
