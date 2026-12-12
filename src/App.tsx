import { useCallback, useMemo, useRef, useState } from 'react';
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
  DEFAULT_ZOOM_INDEX,
  TOOL_LABELS,
  ZOOM_STEPS,
  computeBasePixelScale,
} from './constants/editor';
import {
  canRedo,
  canUndo,
  createLayerHistoryState,
  pushLayerHistorySnapshot,
  redoLayerHistory,
  undoLayerHistory,
} from './engine/history';
import {
  addLayer,
  clearActiveLayer,
  compositeLayers,
  createLayerStack,
  deleteLayer,
  duplicateLayer,
  getActiveLayer,
  mergeLayerDown,
  moveLayer,
  renameLayer,
  resizeLayerStack,
  selectLayer,
  setLayerOpacity,
  setLayerVisibility,
  updateActiveLayerBuffer,
} from './engine/layers';
import { getPixel } from './engine/pixelBuffer';
import { useEditorShortcuts } from './hooks/useEditorShortcuts';
import { useFavoriteColors } from './hooks/useFavoriteColors';
import type {
  CanvasDocument,
  DrawingTool,
  GridDimensions,
  GridPoint,
  HexColor,
  ImportDestination,
  LayerStack,
  PixelBuffer,
  ResizeAnchor,
  ShapeFillMode,
} from './types';

function stripFileExtension(filename: string): string {
  return filename.replace(/\.[^.]+$/, '').trim() || 'Imported';
}

function createCanvasDocument(
  id: string,
  name: string,
  width: number = 16,
  height: number = 16,
  initialBuffer?: PixelBuffer,
  initialLayerName: string = 'Layer 1',
): CanvasDocument {
  const stack = createLayerStack(width, height, initialLayerName, initialBuffer);
  return {
    id,
    name,
    history: createLayerHistoryState(stack),
    zoomIndex: DEFAULT_ZOOM_INDEX,
  };
}

export function App() {
  const nextDocNumberRef = useRef<number>(2);
  const [documents, setDocuments] = useState<CanvasDocument[]>(() => [
    createCanvasDocument('doc-1', 'Canvas 1', 16, 16),
  ]);
  const [activeDocumentId, setActiveDocumentId] = useState<string>('doc-1');
  const [activeTool, setActiveTool] = useState<DrawingTool>('pencil');
  const [shapeFillMode, setShapeFillMode] = useState<ShapeFillMode>('outline');
  const [activeColor, setActiveColor] = useState<HexColor>('#6366f1');
  const [customSwatches, setCustomSwatches] = useState<HexColor[]>([]);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [hoverPoint, setHoverPoint] = useState<GridPoint | null>(null);
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);

  const {
    favoriteColors,
    lastSavedSlot: lastSavedFavoriteSlot,
    selectFavorite: handleSelectFavorite,
    saveFavorite: handleSaveFavorite,
  } = useFavoriteColors(activeColor, setActiveColor);

  const activeDocument = useMemo(() => {
    const match = documents.find((doc) => doc.id === activeDocumentId);
    const resolved = match ?? documents[0];
    if (!resolved) {
      throw new Error('Workspace must contain at least one canvas document.');
    }
    return resolved;
  }, [documents, activeDocumentId]);

  const activeStack = activeDocument.history.present;
  const activeLayer = useMemo(() => getActiveLayer(activeStack), [activeStack]);
  const compositedBuffer = useMemo(() => compositeLayers(activeStack), [activeStack]);

  const zoom = ZOOM_STEPS[activeDocument.zoomIndex] ?? 1;
  const basePixelScale = useMemo(
    () => computeBasePixelScale(activeStack.width, activeStack.height),
    [activeStack.width, activeStack.height],
  );

  const updateActiveDocument = useCallback(
    (updater: (doc: CanvasDocument) => CanvasDocument) => {
      setDocuments((prev) =>
        prev.map((doc) => (doc.id === activeDocument.id ? updater(doc) : doc)),
      );
    },
    [activeDocument.id],
  );

  const pushActiveStackChange = useCallback(
    (transform: (stack: LayerStack) => LayerStack, resetZoom: boolean = false) => {
      updateActiveDocument((doc) => {
        const nextStack = transform(doc.history.present);
        return {
          ...doc,
          history: pushLayerHistorySnapshot(doc.history, nextStack),
          zoomIndex: resetZoom ? DEFAULT_ZOOM_INDEX : doc.zoomIndex,
        };
      });
    },
    [updateActiveDocument],
  );

  // --- Document Tab Operations ---

  const handleSelectDocument = useCallback((documentId: string) => {
    setActiveDocumentId(documentId);
    setHoverPoint(null);
  }, []);

  const handleStepDocument = useCallback((delta: -1 | 1) => {
    setDocuments((prev) => {
      if (prev.length <= 1) {
        return prev;
      }
      setActiveDocumentId((currentId) => {
        const currentIndex = prev.findIndex((doc) => doc.id === currentId);
        const baseIndex = currentIndex >= 0 ? currentIndex : 0;
        const nextIndex = (baseIndex + delta + prev.length) % prev.length;
        return prev[nextIndex]?.id ?? currentId;
      });
      return prev;
    });
    setHoverPoint(null);
  }, []);

  const handlePrevDocument = useCallback(() => {
    handleStepDocument(-1);
  }, [handleStepDocument]);

  const handleNextDocument = useCallback(() => {
    handleStepDocument(1);
  }, [handleStepDocument]);

  const handleCreateDocument = useCallback(() => {
    const number = nextDocNumberRef.current;
    nextDocNumberRef.current += 1;
    const newDoc = createCanvasDocument(`doc-${number}`, `Canvas ${number}`, 16, 16);
    setDocuments((prev) => [...prev, newDoc]);
    setActiveDocumentId(newDoc.id);
    setHoverPoint(null);
  }, []);

  const handleCloseDocument = useCallback((documentId: string) => {
    setDocuments((prev) => {
      if (prev.length <= 1) {
        return prev;
      }
      const index = prev.findIndex((doc) => doc.id === documentId);
      const nextDocs = prev.filter((doc) => doc.id !== documentId);
      setActiveDocumentId((currentId) => {
        if (currentId !== documentId) {
          return currentId;
        }
        const fallbackIndex = Math.min(Math.max(0, index), nextDocs.length - 1);
        return nextDocs[fallbackIndex]?.id ?? nextDocs[0]?.id ?? currentId;
      });
      return nextDocs;
    });
    setHoverPoint(null);
  }, []);

  const handleRenameDocument = useCallback((documentId: string, nextName: string) => {
    const trimmed = nextName.trim();
    if (!trimmed) {
      return;
    }
    setDocuments((prev) =>
      prev.map((doc) => (doc.id === documentId ? { ...doc, name: trimmed } : doc)),
    );
  }, []);

  // --- Drawing, History, Size & Zoom Operations ---

  const handleCommitActiveLayerBuffer = useCallback(
    (nextBuffer: PixelBuffer) => {
      pushActiveStackChange((stack) => updateActiveLayerBuffer(stack, nextBuffer));
    },
    [pushActiveStackChange],
  );

  const handleImportBuffer = useCallback(
    (
      importedBuffer: PixelBuffer,
      destination: ImportDestination,
      sourceFilename: string,
    ) => {
      const baseName = stripFileExtension(sourceFilename);

      if (destination === 'new-tab') {
        const number = nextDocNumberRef.current;
        nextDocNumberRef.current += 1;
        const newDoc = createCanvasDocument(
          `doc-${number}`,
          baseName,
          importedBuffer.width,
          importedBuffer.height,
          importedBuffer,
          baseName,
        );
        setDocuments((prev) => [...prev, newDoc]);
        setActiveDocumentId(newDoc.id);
        setHoverPoint(null);
        return;
      }

      pushActiveStackChange((stack) => {
        const resizedStack =
          stack.width === importedBuffer.width && stack.height === importedBuffer.height
            ? stack
            : resizeLayerStack(stack, {
                width: importedBuffer.width,
                height: importedBuffer.height,
              });

        if (destination === 'replace-layer') {
          return updateActiveLayerBuffer(resizedStack, importedBuffer);
        }

        return addLayer(resizedStack, baseName, importedBuffer);
      }, true);
      setHoverPoint(null);
    },
    [pushActiveStackChange],
  );

  const handleUndo = useCallback(() => {
    updateActiveDocument((doc) => ({
      ...doc,
      history: undoLayerHistory(doc.history),
    }));
  }, [updateActiveDocument]);

  const handleRedo = useCallback(() => {
    updateActiveDocument((doc) => ({
      ...doc,
      history: redoLayerHistory(doc.history),
    }));
  }, [updateActiveDocument]);

  const handleClear = useCallback(() => {
    pushActiveStackChange(clearActiveLayer);
  }, [pushActiveStackChange]);

  const handleChangeDimensions = useCallback(
    (dimensions: GridDimensions, anchor: ResizeAnchor) => {
      pushActiveStackChange(
        (stack) => resizeLayerStack(stack, dimensions, anchor),
        true,
      );
      setHoverPoint(null);
    },
    [pushActiveStackChange],
  );

  const handleZoomIn = useCallback(() => {
    updateActiveDocument((doc) => ({
      ...doc,
      zoomIndex: Math.min(ZOOM_STEPS.length - 1, doc.zoomIndex + 1),
    }));
  }, [updateActiveDocument]);

  const handleZoomOut = useCallback(() => {
    updateActiveDocument((doc) => ({
      ...doc,
      zoomIndex: Math.max(0, doc.zoomIndex - 1),
    }));
  }, [updateActiveDocument]);

  const handleZoomReset = useCallback(() => {
    updateActiveDocument((doc) => ({
      ...doc,
      zoomIndex: DEFAULT_ZOOM_INDEX,
    }));
  }, [updateActiveDocument]);

  // --- Layer Operations ---

  const handleSelectLayer = useCallback(
    (layerId: string) => {
      updateActiveDocument((doc) => ({
        ...doc,
        history: {
          ...doc.history,
          present: selectLayer(doc.history.present, layerId),
        },
      }));
    },
    [updateActiveDocument],
  );

  const handleAddLayer = useCallback(() => {
    pushActiveStackChange((stack) => addLayer(stack));
  }, [pushActiveStackChange]);

  const handleDuplicateLayer = useCallback(
    (layerId: string) => {
      pushActiveStackChange((stack) => duplicateLayer(stack, layerId));
    },
    [pushActiveStackChange],
  );

  const handleDeleteLayer = useCallback(
    (layerId: string) => {
      pushActiveStackChange((stack) => deleteLayer(stack, layerId));
    },
    [pushActiveStackChange],
  );

  const handleRenameLayer = useCallback(
    (layerId: string, nextName: string) => {
      pushActiveStackChange((stack) => renameLayer(stack, layerId, nextName));
    },
    [pushActiveStackChange],
  );

  const handleToggleLayerVisibility = useCallback(
    (layerId: string, visible: boolean) => {
      pushActiveStackChange((stack) => setLayerVisibility(stack, layerId, visible));
    },
    [pushActiveStackChange],
  );

  const handleChangeLayerOpacity = useCallback(
    (layerId: string, opacity: number) => {
      pushActiveStackChange((stack) => setLayerOpacity(stack, layerId, opacity));
    },
    [pushActiveStackChange],
  );

  const handleMoveLayer = useCallback(
    (layerId: string, direction: 'up' | 'down') => {
      pushActiveStackChange((stack) => moveLayer(stack, layerId, direction));
    },
    [pushActiveStackChange],
  );

  const handleMergeLayerDown = useCallback(
    (layerId: string) => {
      pushActiveStackChange((stack) => mergeLayerDown(stack, layerId));
    },
    [pushActiveStackChange],
  );

  // --- Palette Swatches & Shortcuts ---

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
    onUndo: handleUndo,
    onRedo: handleRedo,
    onZoomIn: handleZoomIn,
    onZoomOut: handleZoomOut,
    onZoomReset: handleZoomReset,
    onSelectTool: setActiveTool,
    onSelectFavorite: handleSelectFavorite,
    onSaveFavorite: handleSaveFavorite,
    onPrevDocument: handlePrevDocument,
    onNextDocument: handleNextDocument,
    onNewDocument: handleCreateDocument,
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
          onUndo={handleUndo}
          onRedo={handleRedo}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onZoomReset={handleZoomReset}
          onClear={handleClear}
          onOpenImport={() => setIsImportOpen(true)}
          onOpenExport={() => setIsExportOpen(true)}
          onOpenHelp={() => setIsHelpOpen(true)}
        />
      </header>

      <div className="app-workspace">
        <main className="canvas-stage-column">
          <DocumentTabBar
            documents={documents}
            activeDocumentId={activeDocument.id}
            onSelectDocument={handleSelectDocument}
            onCreateDocument={handleCreateDocument}
            onCloseDocument={handleCloseDocument}
            onRenameDocument={handleRenameDocument}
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
            onCommitActiveLayerBuffer={handleCommitActiveLayerBuffer}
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
              <span>
                [ / ] Tabs · 1-9 Colors · ? Help
              </span>
            </div>
          </footer>
        </main>

        <div className="app-sidebar">
          <SizeSelector
            dimensions={{ width: activeStack.width, height: activeStack.height }}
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
          <LayersPanel
            stack={activeStack}
            onSelectLayer={handleSelectLayer}
            onAddLayer={handleAddLayer}
            onDuplicateLayer={handleDuplicateLayer}
            onDeleteLayer={handleDeleteLayer}
            onRenameLayer={handleRenameLayer}
            onToggleVisibility={handleToggleLayerVisibility}
            onChangeOpacity={handleChangeLayerOpacity}
            onMoveLayer={handleMoveLayer}
            onMergeLayerDown={handleMergeLayerDown}
          />
        </div>
      </div>

      <ImportModal
        isOpen={isImportOpen}
        currentDimensions={{ width: activeStack.width, height: activeStack.height }}
        onClose={() => setIsImportOpen(false)}
        onImport={handleImportBuffer}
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
