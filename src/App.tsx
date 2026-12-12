import { useCallback, useState } from 'react';
import { CanvasSplitStage } from './components/CanvasSplitStage';
import { DocumentTabBar } from './components/DocumentTabBar';
import { ExportModal } from './components/ExportModal';
import { HelpModal } from './components/HelpModal';
import { ImportModal } from './components/ImportModal';
import { LayersPanel } from './components/LayersPanel';
import { PalettePanel } from './components/PalettePanel';
import { SizeSelector } from './components/SizeSelector';
import { Toolbar } from './components/Toolbar';
import { DEFAULT_SWATCHES, TOOL_LABELS, ZOOM_STEPS } from './constants/editor';
import { canRedo, canUndo } from './engine/history';
import { applyAutoOutline } from './engine/outline';
import { getPixel } from './engine/pixelBuffer';
import {
  commitSelectionToBuffer,
  createFullCanvasSelection,
  deleteSelectionFromBuffer,
  getTranslatedSelectionPoints,
  liftSelectionPixels,
  translateSelection,
} from './engine/selection';
import { useEditorShortcuts } from './hooks/useEditorShortcuts';
import { useFavoriteColors } from './hooks/useFavoriteColors';
import { useWorkspaceDocuments } from './hooks/useWorkspaceDocuments';
import type {
  DrawingTool,
  GridDimensions,
  GridPoint,
  HexColor,
  ImportDestination,
  OutlineConnectivity,
  PixelBuffer,
  PixelSelection,
  ResizeAnchor,
  SelectionShape,
  ShapeFillMode,
  SplitDropZone,
  SplitLayout,
} from './types';

export function App() {
  const [activeTool, setActiveTool] = useState<DrawingTool>('pencil');
  const [shapeFillMode, setShapeFillMode] = useState<ShapeFillMode>('outline');
  const [selectionShape, setSelectionShape] = useState<SelectionShape>('rectangle');
  const [outlineColor, setOutlineColor] = useState<HexColor>('#000000');
  const [outlineConnectivity, setOutlineConnectivity] =
    useState<OutlineConnectivity>('4-way');
  const [selection, setSelection] = useState<PixelSelection | null>(null);
  const [activeColor, setActiveColor] = useState<HexColor>('#6366f1');
  const [customSwatches, setCustomSwatches] = useState<HexColor[]>([]);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [hoverPoint, setHoverPoint] = useState<GridPoint | null>(null);
  const [splitLayout, setSplitLayout] = useState<SplitLayout | null>(null);
  const [draggingTabId, setDraggingTabId] = useState<string | null>(null);
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);

  const clearTransientOverlay = useCallback(() => {
    setHoverPoint(null);
    setSelection(null);
  }, []);

  const workspace = useWorkspaceDocuments(clearTransientOverlay);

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

  // --- Selection Lifecycle ---

  const commitActiveSelection = useCallback(
    (target: PixelSelection | null = selection) => {
      if (!target) {
        return;
      }
      const committed = commitSelectionToBuffer(activeLayer.buffer, target);
      setSelection(null);
      if (committed.changed) {
        workspace.commitActiveLayerBuffer(committed.buffer);
      }
    },
    [selection, activeLayer.buffer, workspace],
  );

  const handleCancelSelection = useCallback(() => {
    setSelection(null);
  }, []);

  const handleDeleteSelection = useCallback(() => {
    if (!selection || !activeLayer.visible) {
      return;
    }
    const deleted = deleteSelectionFromBuffer(activeLayer.buffer, selection);
    setSelection(null);
    if (deleted.changed) {
      workspace.commitActiveLayerBuffer(deleted.buffer);
    }
  }, [selection, activeLayer.visible, activeLayer.buffer, workspace]);

  const handleApplyAutoOutline = useCallback(() => {
    if (!activeLayer.visible) {
      return;
    }

    let targetBuffer = activeLayer.buffer;
    let maskPoints: GridPoint[] | null = null;
    let hadFloatingSelection = false;

    if (selection) {
      maskPoints = getTranslatedSelectionPoints(selection);
      if (selection.floatingPixels !== null) {
        hadFloatingSelection = true;
        targetBuffer = commitSelectionToBuffer(activeLayer.buffer, selection).buffer;
      }
    }

    const outlined = applyAutoOutline(
      targetBuffer,
      outlineColor,
      outlineConnectivity,
      maskPoints,
    );

    if (hadFloatingSelection) {
      setSelection(null);
    }

    if (outlined.changed || hadFloatingSelection) {
      workspace.commitActiveLayerBuffer(outlined.buffer);
    }
  }, [
    activeLayer.visible,
    activeLayer.buffer,
    selection,
    outlineColor,
    outlineConnectivity,
    workspace,
  ]);

  const handleToggleOutlineConnectivity = useCallback(() => {
    setOutlineConnectivity((prev) => (prev === '4-way' ? '8-way' : '4-way'));
  }, []);

  const handleNudgeSelection = useCallback(
    (dx: number, dy: number) => {
      if (!selection || !activeLayer.visible) {
        return;
      }
      const lifted = liftSelectionPixels(activeLayer.buffer, selection, false);
      setSelection(translateSelection(lifted, dx, dy));
    },
    [selection, activeLayer.visible, activeLayer.buffer],
  );

  const handleSelectAll = useCallback(() => {
    if (!activeLayer.visible) {
      return;
    }
    if (selection?.floatingPixels) {
      commitActiveSelection(selection);
    }
    setActiveTool('select');
    setSelection(
      createFullCanvasSelection({
        width: activeStack.width,
        height: activeStack.height,
      }),
    );
  }, [
    activeLayer.visible,
    selection,
    commitActiveSelection,
    activeStack.width,
    activeStack.height,
  ]);

  // --- Tool / Workspace Transitions (auto-commit floating selection cleanly) ---

  const handleSelectTool = useCallback(
    (nextTool: DrawingTool) => {
      if (nextTool !== 'select' && selection) {
        commitActiveSelection(selection);
      }
      setActiveTool(nextTool);
    },
    [selection, commitActiveSelection],
  );

  const handleSelectDocument = useCallback(
    (documentId: string) => {
      if (selection) {
        commitActiveSelection(selection);
      }
      setSplitLayout((prev) => {
        if (!prev) {
          return null;
        }
        return prev.activePaneIndex === 0
          ? { ...prev, firstDocumentId: documentId }
          : { ...prev, secondDocumentId: documentId };
      });
      workspace.selectDocument(documentId);
    },
    [selection, commitActiveSelection, workspace],
  );

  const handleCloseDocument = useCallback(
    (documentId: string) => {
      setSplitLayout((prev) => {
        if (!prev) {
          return null;
        }
        if (prev.firstDocumentId === documentId || prev.secondDocumentId === documentId) {
          return null;
        }
        return prev;
      });
      workspace.closeDocument(documentId);
    },
    [workspace],
  );

  const handleDropTabToSplit = useCallback(
    (droppedDocId: string, zone: SplitDropZone) => {
      if (selection) {
        commitActiveSelection(selection);
      }
      const baseDocId = activeDocument.id;

      let nextLayout: SplitLayout;
      switch (zone) {
        case 'left':
          nextLayout = {
            direction: 'horizontal',
            firstDocumentId: droppedDocId,
            secondDocumentId: baseDocId,
            activePaneIndex: 0,
          };
          break;
        case 'right':
          nextLayout = {
            direction: 'horizontal',
            firstDocumentId: baseDocId,
            secondDocumentId: droppedDocId,
            activePaneIndex: 1,
          };
          break;
        case 'top':
          nextLayout = {
            direction: 'vertical',
            firstDocumentId: droppedDocId,
            secondDocumentId: baseDocId,
            activePaneIndex: 0,
          };
          break;
        case 'bottom':
          nextLayout = {
            direction: 'vertical',
            firstDocumentId: baseDocId,
            secondDocumentId: droppedDocId,
            activePaneIndex: 1,
          };
          break;
      }

      setSplitLayout(nextLayout);
      setDraggingTabId(null);
      workspace.selectDocument(droppedDocId);
    },
    [selection, commitActiveSelection, activeDocument.id, workspace],
  );

  const handleFocusPane = useCallback(
    (paneIndex: 0 | 1) => {
      if (!splitLayout || splitLayout.activePaneIndex === paneIndex) {
        return;
      }
      if (selection) {
        commitActiveSelection(selection);
      }
      const targetDocId =
        paneIndex === 0 ? splitLayout.firstDocumentId : splitLayout.secondDocumentId;
      setSplitLayout((prev) => (prev ? { ...prev, activePaneIndex: paneIndex } : null));
      workspace.selectDocument(targetDocId);
    },
    [splitLayout, selection, commitActiveSelection, workspace],
  );

  const handleAssignPaneDocument = useCallback(
    (paneIndex: 0 | 1, documentId: string) => {
      if (selection) {
        commitActiveSelection(selection);
      }
      setSplitLayout((prev) => {
        if (!prev) {
          return null;
        }
        return paneIndex === 0
          ? { ...prev, firstDocumentId: documentId, activePaneIndex: 0 }
          : { ...prev, secondDocumentId: documentId, activePaneIndex: 1 };
      });
      workspace.selectDocument(documentId);
    },
    [selection, commitActiveSelection, workspace],
  );

  const handleCloseSplitPane = useCallback(
    (closingPaneIndex: 0 | 1) => {
      if (selection) {
        commitActiveSelection(selection);
      }
      if (splitLayout) {
        const remainingDocId =
          closingPaneIndex === 0
            ? splitLayout.secondDocumentId
            : splitLayout.firstDocumentId;
        workspace.selectDocument(remainingDocId);
      }
      setSplitLayout(null);
    },
    [selection, commitActiveSelection, splitLayout, workspace],
  );

  const handlePrevDocument = useCallback(() => {
    if (selection) {
      commitActiveSelection(selection);
    }
    if (splitLayout) {
      handleFocusPane(splitLayout.activePaneIndex === 0 ? 1 : 0);
      return;
    }
    workspace.prevDocument();
  }, [selection, commitActiveSelection, splitLayout, handleFocusPane, workspace]);

  const handleNextDocument = useCallback(() => {
    if (selection) {
      commitActiveSelection(selection);
    }
    if (splitLayout) {
      handleFocusPane(splitLayout.activePaneIndex === 0 ? 1 : 0);
      return;
    }
    workspace.nextDocument();
  }, [selection, commitActiveSelection, splitLayout, handleFocusPane, workspace]);

  const handleCreateDocument = useCallback(() => {
    if (selection) {
      commitActiveSelection(selection);
    }
    workspace.createDocument();
  }, [selection, commitActiveSelection, workspace]);

  const handleUndo = useCallback(() => {
    setSelection(null);
    workspace.undo();
  }, [workspace]);

  const handleRedo = useCallback(() => {
    setSelection(null);
    workspace.redo();
  }, [workspace]);

  const handleClearLayer = useCallback(() => {
    setSelection(null);
    workspace.clearLayer();
  }, [workspace]);

  const handleChangeDimensions = useCallback(
    (dimensions: GridDimensions, anchor: ResizeAnchor) => {
      if (selection) {
        commitActiveSelection(selection);
      }
      workspace.changeDimensions(dimensions, anchor);
    },
    [selection, commitActiveSelection, workspace],
  );

  const handleImportBuffer = useCallback(
    (
      importedBuffer: PixelBuffer,
      destination: ImportDestination,
      sourceFilename: string,
    ) => {
      setSelection(null);
      workspace.importBuffer(importedBuffer, destination, sourceFilename);
    },
    [workspace],
  );

  const handleOpenExport = useCallback(() => {
    if (selection) {
      commitActiveSelection(selection);
    }
    setIsExportOpen(true);
  }, [selection, commitActiveSelection]);

  const handleSelectLayer = useCallback(
    (layerId: string) => {
      if (selection) {
        commitActiveSelection(selection);
      }
      workspace.selectActiveLayer(layerId);
    },
    [selection, commitActiveSelection, workspace],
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
    hasSelection: selection !== null,
    onUndo: handleUndo,
    onRedo: handleRedo,
    onZoomIn: workspace.zoomIn,
    onZoomOut: workspace.zoomOut,
    onZoomReset: workspace.zoomReset,
    onSelectTool: handleSelectTool,
    onSelectAll: handleSelectAll,
    onNudgeSelection: handleNudgeSelection,
    onCommitSelection: () => commitActiveSelection(selection),
    onCancelSelection: handleCancelSelection,
    onDeleteSelection: handleDeleteSelection,
    onApplyAutoOutline: handleApplyAutoOutline,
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
          selectionShape={selectionShape}
          outlineColor={outlineColor}
          outlineConnectivity={outlineConnectivity}
          canApplyAutoOutline={activeLayer.visible}
          showGrid={showGrid}
          canUndo={canUndo(activeDocument.history)}
          canRedo={canRedo(activeDocument.history)}
          zoom={zoom}
          canZoomIn={activeDocument.zoomIndex < ZOOM_STEPS.length - 1}
          canZoomOut={activeDocument.zoomIndex > 0}
          onSelectTool={handleSelectTool}
          onChangeShapeFillMode={setShapeFillMode}
          onChangeSelectionShape={setSelectionShape}
          onChangeOutlineColor={setOutlineColor}
          onApplyAutoOutline={handleApplyAutoOutline}
          onToggleOutlineConnectivity={handleToggleOutlineConnectivity}
          onToggleGrid={() => setShowGrid((prev) => !prev)}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onZoomIn={workspace.zoomIn}
          onZoomOut={workspace.zoomOut}
          onZoomReset={workspace.zoomReset}
          onClear={handleClearLayer}
          onOpenImport={() => setIsImportOpen(true)}
          onOpenExport={handleOpenExport}
          onOpenHelp={() => setIsHelpOpen(true)}
        />
      </header>

      <div className="app-workspace">
        <main className="canvas-stage-column">
          <DocumentTabBar
            documents={workspace.documents}
            activeDocumentId={activeDocument.id}
            onSelectDocument={handleSelectDocument}
            onCreateDocument={handleCreateDocument}
            onCloseDocument={handleCloseDocument}
            onRenameDocument={workspace.renameDocument}
            onReorderDocuments={workspace.reorderDocuments}
            onTabDragStart={setDraggingTabId}
            onTabDragEnd={() => setDraggingTabId(null)}
          />

          <CanvasSplitStage
            documents={workspace.documents}
            activeDocument={activeDocument}
            activeCompositedBuffer={compositedBuffer}
            splitLayout={splitLayout}
            draggingTabId={draggingTabId}
            activeTool={activeTool}
            shapeFillMode={shapeFillMode}
            selectionShape={selectionShape}
            selection={selection}
            activeColor={activeColor}
            showGrid={showGrid}
            onFocusPane={handleFocusPane}
            onAssignPaneDocument={handleAssignPaneDocument}
            onCloseSplitPane={handleCloseSplitPane}
            onDropTabToSplit={handleDropTabToSplit}
            onCommitLayerBuffer={workspace.commitLayerBufferForDocument}
            onChangeSelection={setSelection}
            onCommitSelection={commitActiveSelection}
            onPickColor={setActiveColor}
            onHoverPoint={setHoverPoint}
            onZoomDocumentIn={workspace.zoomDocumentIn}
            onZoomDocumentOut={workspace.zoomDocumentOut}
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
              {activeTool === 'select' && (
                <span className="status-item">
                  Mask:{' '}
                  <span className="status-mono">
                    {selectionShape === 'rectangle'
                      ? 'Rect'
                      : selectionShape === 'ellipse'
                        ? 'Ellipse'
                        : 'Wand'}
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
                {selection
                  ? `Selected ${selection.basePoints.length} px · Drag / Arrows to move · Enter apply · Del clear · Esc cancel`
                  : '[ / ] Tabs · 1-9 Colors · M Select · ? Help'}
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
            onSelectLayer={handleSelectLayer}
            onAddLayer={() => {
              if (selection) commitActiveSelection(selection);
              workspace.addNewLayer();
            }}
            onDuplicateLayer={(id) => {
              if (selection) commitActiveSelection(selection);
              workspace.duplicateLayerById(id);
            }}
            onDeleteLayer={(id) => {
              setSelection(null);
              workspace.deleteLayerById(id);
            }}
            onRenameLayer={workspace.renameLayerById}
            onToggleVisibility={workspace.toggleLayerVisibility}
            onPreviewOpacity={workspace.previewLayerOpacity}
            onCommitOpacity={workspace.commitLayerOpacity}
            onMoveLayer={(id, dir) => {
              if (selection) commitActiveSelection(selection);
              workspace.moveLayerById(id, dir);
            }}
            onMergeLayerDown={(id) => {
              if (selection) commitActiveSelection(selection);
              workspace.mergeLayerDownById(id);
            }}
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
