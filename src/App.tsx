import { useCallback, useMemo, useState } from 'react';
import { DocumentTabBar } from './components/DocumentTabBar';
import { ExportModal } from './components/ExportModal';
import { HelpModal } from './components/HelpModal';
import { ImportModal } from './components/ImportModal';
import { LayersPanel } from './components/LayersPanel';
import { PalettePanel } from './components/PalettePanel';
import { PixelCanvas } from './components/PixelCanvas';
import { SizeSelector } from './components/SizeSelector';
import { Toolbar } from './components/Toolbar';
import {
  DEFAULT_SWATCHES,
  TOOL_LABELS,
  ZOOM_STEPS,
  computeBasePixelScale,
} from './constants/editor';
import { canRedo, canUndo } from './engine/history';
import { getPixel } from './engine/pixelBuffer';
import { useEditorShortcuts } from './hooks/useEditorShortcuts';
import { useFavoriteColors } from './hooks/useFavoriteColors';
import { useWorkspaceDocuments } from './hooks/useWorkspaceDocuments';
import type { DrawingTool, GridPoint, HexColor, ShapeFillMode } from './types';

export function App() {
  const [activeTool, setActiveTool] = useState<DrawingTool>('pencil');
  const [shapeFillMode, setShapeFillMode] = useState<ShapeFillMode>('outline');
  const [activeColor, setActiveColor] = useState<HexColor>('#6366f1');
  const [customSwatches, setCustomSwatches] = useState<HexColor[]>([]);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [hoverPoint, setHoverPoint] = useState<GridPoint | null>(null);
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);

  const clearHover = useCallback(() => setHoverPoint(null), []);
  const workspace = useWorkspaceDocuments(clearHover);

  const {
    favoriteColors,
    lastSavedSlot: lastSavedFavoriteSlot,
    isDefaultFavorites,
    selectFavorite: handleSelectFavorite,
    saveFavorite: handleSaveFavorite,
    resetFavorites: handleResetFavorites,
  } = useFavoriteColors(activeColor, setActiveColor);

  const { activeDocument, activeStack, activeLayer, compositedBuffer } = workspace;
  const zoom = ZOOM_STEPS[activeDocument.zoomIndex] ?? 1;
  const basePixelScale = useMemo(
    () => computeBasePixelScale(activeStack.width, activeStack.height),
    [activeStack.width, activeStack.height],
  );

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
    disabled: isImportOpen || isExportOpen || isHelpOpen,
    onUndo: workspace.undo,
    onRedo: workspace.redo,
    onZoomIn: workspace.zoomIn,
    onZoomOut: workspace.zoomOut,
    onZoomReset: workspace.zoomReset,
    onSelectTool: setActiveTool,
    onSelectFavorite: handleSelectFavorite,
    onSaveFavorite: handleSaveFavorite,
    onPrevDocument: workspace.prevDocument,
    onNextDocument: workspace.nextDocument,
    onNewDocument: workspace.createDocument,
    onOpenHelp: () => setIsHelpOpen(true),
  });

  const hoveredColor = hoverPoint
    ? getPixel(compositedBuffer, hoverPoint.x, hoverPoint.y)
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
          canUndo={canUndo(activeDocument.history)}
          canRedo={canRedo(activeDocument.history)}
          zoom={zoom}
          canZoomIn={activeDocument.zoomIndex < ZOOM_STEPS.length - 1}
          canZoomOut={activeDocument.zoomIndex > 0}
          onSelectTool={setActiveTool}
          onChangeShapeFillMode={setShapeFillMode}
          onToggleGrid={() => setShowGrid((prev) => !prev)}
          onUndo={workspace.undo}
          onRedo={workspace.redo}
          onZoomIn={workspace.zoomIn}
          onZoomOut={workspace.zoomOut}
          onZoomReset={workspace.zoomReset}
          onClear={workspace.clearLayer}
          onOpenImport={() => setIsImportOpen(true)}
          onOpenExport={() => setIsExportOpen(true)}
          onOpenHelp={() => setIsHelpOpen(true)}
        />
      </header>

      <div className="app-workspace">
        <main className="canvas-stage-column">
          <DocumentTabBar
            documents={workspace.documents}
            activeDocumentId={activeDocument.id}
            onSelectDocument={workspace.selectDocument}
            onCreateDocument={workspace.createDocument}
            onCloseDocument={workspace.closeDocument}
            onRenameDocument={workspace.renameDocument}
          />

          <PixelCanvas
            layerStack={activeStack}
            compositedBuffer={compositedBuffer}
            activeTool={activeTool}
            shapeFillMode={shapeFillMode}
            activeColor={activeColor}
            showGrid={showGrid}
            pixelScale={basePixelScale}
            zoom={zoom}
            onCommitActiveLayerBuffer={workspace.commitActiveLayerBuffer}
            onPickColor={setActiveColor}
            onHoverPoint={setHoverPoint}
            onZoomIn={workspace.zoomIn}
            onZoomOut={workspace.zoomOut}
          />

          <footer className="status-bar" aria-label="Editor Status">
            <div className="status-group">
              <span className="status-item">
                Canvas:{' '}
                <span className="status-mono">
                  {activeStack.width}x{activeStack.height}
                </span>
              </span>
              <span className="status-item">
                Layer:{' '}
                <span className="status-mono">
                  {activeLayer.name}
                  {!activeLayer.visible ? ' (Hidden)' : ''}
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
              <span>[ / ] Tabs · 1-9 Colors · ? Help</span>
            </div>
          </footer>
        </main>

        <div className="app-sidebar">
          <SizeSelector
            dimensions={{ width: activeStack.width, height: activeStack.height }}
            onChangeDimensions={workspace.changeDimensions}
          />
          <PalettePanel
            activeColor={activeColor}
            favoriteColors={favoriteColors}
            lastSavedFavoriteSlot={lastSavedFavoriteSlot}
            isDefaultFavorites={isDefaultFavorites}
            swatches={DEFAULT_SWATCHES}
            customSwatches={customSwatches}
            onSelectColor={setActiveColor}
            onSelectFavorite={handleSelectFavorite}
            onSaveFavorite={handleSaveFavorite}
            onResetFavorites={handleResetFavorites}
            onAddSwatch={handleAddSwatch}
          />
          <LayersPanel
            stack={activeStack}
            onSelectLayer={workspace.selectActiveLayer}
            onAddLayer={workspace.addNewLayer}
            onDuplicateLayer={workspace.duplicateLayerById}
            onDeleteLayer={workspace.deleteLayerById}
            onRenameLayer={workspace.renameLayerById}
            onToggleVisibility={workspace.toggleLayerVisibility}
            onPreviewOpacity={workspace.previewLayerOpacity}
            onCommitOpacity={workspace.commitLayerOpacity}
            onMoveLayer={workspace.moveLayerById}
            onMergeLayerDown={workspace.mergeLayerDownById}
          />
        </div>
      </div>

      <ImportModal
        isOpen={isImportOpen}
        currentDimensions={{ width: activeStack.width, height: activeStack.height }}
        onClose={() => setIsImportOpen(false)}
        onImport={workspace.importBuffer}
      />

      <ExportModal
        isOpen={isExportOpen}
        buffer={compositedBuffer}
        documentName={activeDocument.name}
        onClose={() => setIsExportOpen(false)}
      />

      <HelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
    </div>
  );
}

export default App;
