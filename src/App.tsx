import { useCallback, useMemo, useState } from 'react';
import { AdjustColorModal } from './components/AdjustColorModal';
import { CanvasSplitStage } from './components/CanvasSplitStage';
import { DocumentTabBar } from './components/DocumentTabBar';
import { ExportModal } from './components/ExportModal';
import { HelpModal } from './components/HelpModal';
import { ImportModal } from './components/ImportModal';
import { LayersPanel } from './components/LayersPanel';
import { LivePreviewPanel } from './components/LivePreviewPanel';
import { PalettePanel } from './components/PalettePanel';
import { ReferenceOverlayModal } from './components/ReferenceOverlayModal';
import { SizeSelector } from './components/SizeSelector';
import { StatusBar } from './components/StatusBar';
import { ToolOptionsBar } from './components/ToolOptionsBar';
import { Toolbar } from './components/Toolbar';
import { DEFAULT_SWATCHES, ZOOM_STEPS } from './constants/editor';
import { clampBrushSize } from './engine/drawingTools';
import { canRedo, canUndo } from './engine/history';
import { updateActiveLayerBuffer } from './engine/layers';
import { applyAutoOutline } from './engine/outline';
import {
  extractPaletteFromBuffer,
  replaceColorInBuffer,
} from './engine/paletteTools';
import { getPixel } from './engine/pixelBuffer';
import {
  commitSelectionToBuffer,
  createFullCanvasSelection,
  deleteSelectionFromBuffer,
  getTranslatedSelectionPoints,
  liftSelectionPixels,
  translateSelection,
} from './engine/selection';
import { getNextSymmetryMode } from './engine/symmetry';
import { transformPixelBuffer, transformSelection } from './engine/transform';
import { useCustomSwatches } from './hooks/useCustomSwatches';
import { useEditorShortcuts } from './hooks/useEditorShortcuts';
import { useFavoriteColors } from './hooks/useFavoriteColors';
import { usePixelClipboard } from './hooks/usePixelClipboard';
import { useProjectPersistence } from './hooks/useProjectPersistence';
import { useSplitView } from './hooks/useSplitView';
import { useWorkspaceDocuments } from './hooks/useWorkspaceDocuments';
import type {
  CanvasDocument,
  CanvasReferenceOverlay,
  CanvasToolOptions,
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
  ShadeMode,
  ShapeFillMode,
  SymmetryMode,
  TransformAction,
} from './types';

export function App() {
  const [activeTool, setActiveTool] = useState<DrawingTool>('pencil');
  const [brushSize, setBrushSize] = useState<number>(1);
  const [pixelPerfect, setPixelPerfect] = useState<boolean>(false);
  const [ditherMode, setDitherMode] = useState<boolean>(false);
  const [shadeMode, setShadeMode] = useState<ShadeMode>('darken');
  const [shadeHueShift, setShadeHueShift] = useState<boolean>(true);
  const [shapeFillMode, setShapeFillMode] = useState<ShapeFillMode>('outline');
  const [selectionShape, setSelectionShape] = useState<SelectionShape>('rectangle');
  const [symmetryMode, setSymmetryMode] = useState<SymmetryMode>('none');
  const [outlineColor, setOutlineColor] = useState<HexColor>('#000000');
  const [outlineConnectivity, setOutlineConnectivity] =
    useState<OutlineConnectivity>('4-way');
  const [selection, setSelection] = useState<PixelSelection | null>(null);
  const [activeColor, setActiveColor] = useState<HexColor>('#6366f1');
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [hoverPoint, setHoverPoint] = useState<GridPoint | null>(null);
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);
  const [isAdjustColorOpen, setIsAdjustColorOpen] = useState<boolean>(false);
  const [isReferenceOpen, setIsReferenceOpen] = useState<boolean>(false);
  const [referenceOverlay, setReferenceOverlay] =
    useState<CanvasReferenceOverlay | null>(null);

  const clearTransientOverlay = useCallback(() => {
    setHoverPoint(null);
    setSelection(null);
  }, []);

  const workspace = useWorkspaceDocuments(clearTransientOverlay);
  const { customSwatches, addCustomSwatch } = useCustomSwatches();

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

  const toolOptions = useMemo<CanvasToolOptions>(
    () => ({
      activeTool,
      brushSize,
      pixelPerfect,
      ditherMode,
      shadeMode,
      shadeHueShift,
      shapeFillMode,
      selectionShape,
      symmetryMode,
      activeColor,
      showGrid,
      referenceOverlay,
    }),
    [
      activeTool,
      brushSize,
      pixelPerfect,
      ditherMode,
      shadeMode,
      shadeHueShift,
      shapeFillMode,
      selectionShape,
      symmetryMode,
      activeColor,
      showGrid,
      referenceOverlay,
    ],
  );

  // --- Selection Lifecycle & Synchronous Save Flush ---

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

  const flushSelectionIfPresent = useCallback(() => {
    if (selection) {
      commitActiveSelection(selection);
    }
  }, [selection, commitActiveSelection]);

  const prepareDocumentsForSave = useCallback((): readonly CanvasDocument[] => {
    if (!selection) {
      return workspace.documents;
    }
    const committed = commitSelectionToBuffer(activeLayer.buffer, selection);
    setSelection(null);
    if (!committed.changed) {
      return workspace.documents;
    }
    workspace.commitActiveLayerBuffer(committed.buffer);
    const updatedStack = updateActiveLayerBuffer(activeStack, committed.buffer);
    return workspace.documents.map((doc) =>
      doc.id === activeDocument.id
        ? {
            ...doc,
            history: {
              ...doc.history,
              present: updatedStack,
            },
          }
        : doc,
    );
  }, [selection, activeLayer.buffer, activeStack, activeDocument.id, workspace]);

  const splitView = useSplitView({
    activeDocumentId: activeDocument.id,
    onBeforeFocusChange: flushSelectionIfPresent,
    onSelectWorkspaceDocument: workspace.selectDocument,
    onCloseWorkspaceDocument: workspace.closeDocument,
    onPrevWorkspaceDocument: workspace.prevDocument,
    onNextWorkspaceDocument: workspace.nextDocument,
  });

  const handleClearSelection = useCallback(() => {
    setSelection(null);
  }, []);

  const persistence = useProjectPersistence({
    documents: workspace.documents,
    activeDocumentId: activeDocument.id,
    activeDocumentName: activeDocument.name,
    splitLayout: splitView.splitLayout,
    restoreWorkspace: workspace.restoreWorkspace,
    restoreSplitLayout: splitView.restoreSplitLayout,
    onBeforeProjectLoad: handleClearSelection,
    prepareDocumentsForSave,
  });

  // --- Pixel Editing Actions (Transform, Outline, Selection) ---

  const handleCycleSymmetryMode = useCallback(() => {
    setSymmetryMode((prev) => getNextSymmetryMode(prev));
  }, []);

  const handleChangeBrushSize = useCallback((nextSize: number) => {
    setBrushSize(clampBrushSize(nextSize));
  }, []);

  const handleDecreaseBrushSize = useCallback(() => {
    setBrushSize((prev) => clampBrushSize(prev - 1));
  }, []);

  const handleIncreaseBrushSize = useCallback(() => {
    setBrushSize((prev) => clampBrushSize(prev + 1));
  }, []);

  const handleTogglePixelPerfect = useCallback(() => {
    setPixelPerfect((prev) => {
      const next = !prev;
      if (next) {
        setBrushSize(1);
        setDitherMode(false);
      }
      return next;
    });
  }, []);

  const handleToggleDitherMode = useCallback(() => {
    setDitherMode((prev) => !prev);
  }, []);

  const handleToggleShadeHueShift = useCallback(() => {
    setShadeHueShift((prev) => !prev);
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
    if (activeLayer.alphaLock) {
      persistence.showNotice(
        'error',
        'Disable Alpha Lock on this layer before applying Auto Outline.',
      );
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
    activeLayer.alphaLock,
    persistence,
    workspace,
  ]);

  const handleToggleOutlineConnectivity = useCallback(() => {
    setOutlineConnectivity((prev) => (prev === '4-way' ? '8-way' : '4-way'));
  }, []);

  const handleReplaceColor = useCallback(
    (sourceColor: HexColor, targetColor: HexColor) => {
      if (!activeLayer.visible) {
        persistence.showNotice('error', 'Unhide the active layer before replacing colors.');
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

      const result = replaceColorInBuffer(
        targetBuffer,
        sourceColor,
        targetColor,
        maskPoints,
      );

      if (hadFloatingSelection) {
        setSelection(null);
      }

      if (result.changed) {
        workspace.commitActiveLayerBuffer(result.buffer);
        persistence.showNotice(
          'info',
          `Replaced ${result.replacedCount} px (${sourceColor.toUpperCase()} → ${targetColor.toUpperCase()})`,
        );
      } else {
        if (hadFloatingSelection) {
          workspace.commitActiveLayerBuffer(targetBuffer);
        }
        persistence.showNotice(
          'info',
          `No ${sourceColor.toUpperCase()} pixels found in ${selection ? 'selection' : 'active layer'}`,
        );
      }
    },
    [activeLayer.visible, activeLayer.buffer, selection, workspace, persistence],
  );

  const handleTransform = useCallback(
    (action: TransformAction) => {
      if (!activeLayer.visible) {
        persistence.showNotice('error', 'Unhide the active layer before transforming.');
        return;
      }

      const actionLabels: Record<TransformAction, string> = {
        'flip-h': 'Flipped horizontally',
        'flip-v': 'Flipped vertically',
        'rotate-cw': 'Rotated 90° CW',
        'rotate-ccw': 'Rotated 90° CCW',
      };

      if (selection) {
        const transformed = transformSelection(activeLayer.buffer, selection, action);
        setSelection(transformed);
        persistence.showNotice('info', `${actionLabels[action]} (selection)`);
        return;
      }

      const result = transformPixelBuffer(activeLayer.buffer, action);
      if (result.changed) {
        workspace.commitActiveLayerBuffer(result.buffer);
        persistence.showNotice('info', `${actionLabels[action]} (layer)`);
      }
    },
    [activeLayer.visible, activeLayer.buffer, selection, workspace, persistence],
  );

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

  // --- Tool & Workspace Transitions ---

  const handleSelectTool = useCallback(
    (nextTool: DrawingTool) => {
      if (nextTool !== 'select' && selection) {
        commitActiveSelection(selection);
      }
      setActiveTool(nextTool);
    },
    [selection, commitActiveSelection],
  );

  const handleActivateSelectTool = useCallback(() => {
    setActiveTool('select');
  }, []);

  const handleCreateDocument = useCallback(() => {
    flushSelectionIfPresent();
    const createdId = workspace.createDocument();
    splitView.syncCreatedDocument(createdId);
  }, [flushSelectionIfPresent, workspace, splitView]);

  const handleUndo = useCallback(() => {
    setSelection(null);
    workspace.undo();
  }, [workspace]);

  const handleRedo = useCallback(() => {
    setSelection(null);
    workspace.redo();
  }, [workspace]);

  const handleClearLayer = useCallback(() => {
    if (activeLayer.alphaLock) {
      persistence.showNotice(
        'error',
        'Disable Alpha Lock on this layer before clearing.',
      );
      return;
    }
    setSelection(null);
    workspace.clearLayer();
  }, [activeLayer.alphaLock, persistence, workspace]);

  const handleChangeDimensions = useCallback(
    (dimensions: GridDimensions, anchor: ResizeAnchor) => {
      flushSelectionIfPresent();
      workspace.changeDimensions(dimensions, anchor);
    },
    [flushSelectionIfPresent, workspace],
  );

  const handleImportBuffer = useCallback(
    (
      importedBuffer: PixelBuffer,
      destination: ImportDestination,
      sourceFilename: string,
    ) => {
      setSelection(null);
      const createdId = workspace.importBuffer(
        importedBuffer,
        destination,
        sourceFilename,
      );
      if (createdId) {
        splitView.syncCreatedDocument(createdId);
      }
    },
    [workspace, splitView],
  );

  const handleOpenExport = useCallback(() => {
    flushSelectionIfPresent();
    setIsExportOpen(true);
  }, [flushSelectionIfPresent]);

  const handleOpenAdjustColor = useCallback(() => {
    if (!activeLayer.visible) {
      persistence.showNotice('error', 'Unhide the active layer before adjusting colors.');
      return;
    }
    if (selection?.floatingPixels !== null && selection) {
      commitActiveSelection(selection);
    }
    setIsAdjustColorOpen(true);
  }, [activeLayer.visible, selection, commitActiveSelection, persistence]);

  const handleApplyHslAdjustment = useCallback(
    (adjustedBuffer: PixelBuffer, adjustedCount: number) => {
      workspace.commitActiveLayerBuffer(adjustedBuffer);
      persistence.showNotice(
        'info',
        `Adjusted HSL for ${adjustedCount} px (${selection ? 'selection' : 'layer'})`,
      );
    },
    [workspace, persistence, selection],
  );

  const handleToggleReferenceVisibility = useCallback(() => {
    setReferenceOverlay((prev) =>
      prev ? { ...prev, visible: !prev.visible } : null,
    );
  }, []);

  const handleSelectLayer = useCallback(
    (layerId: string) => {
      flushSelectionIfPresent();
      workspace.selectActiveLayer(layerId);
    },
    [flushSelectionIfPresent, workspace],
  );

  const isAnyModalOpen =
    isImportOpen ||
    isExportOpen ||
    isHelpOpen ||
    isAdjustColorOpen ||
    isReferenceOpen;

  const pixelClipboard = usePixelClipboard({
    disabled: isAnyModalOpen,
    activeLayerBuffer: activeLayer.buffer,
    isActiveLayerVisible: activeLayer.visible,
    selection,
    onCommitActiveLayerBuffer: workspace.commitActiveLayerBuffer,
    onChangeSelection: setSelection,
    onActivateSelectTool: handleActivateSelectTool,
    onNotify: persistence.showNotice,
  });

  useEditorShortcuts({
    disabled: isAnyModalOpen,
    hasSelection: selection !== null,
    onUndo: handleUndo,
    onRedo: handleRedo,
    onZoomIn: workspace.zoomIn,
    onZoomOut: workspace.zoomOut,
    onZoomReset: workspace.zoomReset,
    onSelectTool: handleSelectTool,
    onSelectAll: handleSelectAll,
    onCopy: pixelClipboard.copySelection,
    onCut: pixelClipboard.cutSelection,
    onNudgeSelection: handleNudgeSelection,
    onCommitSelection: () => commitActiveSelection(selection),
    onCancelSelection: handleClearSelection,
    onDeleteSelection: handleDeleteSelection,
    onApplyAutoOutline: handleApplyAutoOutline,
    onTransform: handleTransform,
    onCycleSymmetryMode: handleCycleSymmetryMode,
    onDecreaseBrushSize: handleDecreaseBrushSize,
    onIncreaseBrushSize: handleIncreaseBrushSize,
    onTogglePixelPerfect: handleTogglePixelPerfect,
    onToggleDitherMode: handleToggleDitherMode,
    onSaveProject: persistence.saveProjectFile,
    onOpenAdjustColor: handleOpenAdjustColor,
    onSelectFavorite: handleSelectFavorite,
    onSaveFavorite: handleSaveFavorite,
    onPrevDocument: splitView.prevDocumentOrPane,
    onNextDocument: splitView.nextDocumentOrPane,
    onNewDocument: handleCreateDocument,
    onOpenHelp: () => setIsHelpOpen(true),
  });

  const canvasColors = useMemo(
    () => extractPaletteFromBuffer(compositedBuffer),
    [compositedBuffer],
  );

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
          canCopyCut={activeLayer.visible}
          canPaste={activeLayer.visible && pixelClipboard.hasClipboard}
          showGrid={showGrid}
          hasReferenceOverlay={referenceOverlay !== null}
          isReferenceOverlayVisible={Boolean(referenceOverlay?.visible)}
          canUndo={canUndo(activeDocument.history)}
          canRedo={canRedo(activeDocument.history)}
          zoom={zoom}
          canZoomIn={activeDocument.zoomIndex < ZOOM_STEPS.length - 1}
          canZoomOut={activeDocument.zoomIndex > 0}
          onToggleGrid={() => setShowGrid((prev) => !prev)}
          onOpenReferenceOverlay={() => setIsReferenceOpen(true)}
          onToggleReferenceOverlayVisibility={handleToggleReferenceVisibility}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onCut={pixelClipboard.cutSelection}
          onCopy={pixelClipboard.copySelection}
          onPaste={pixelClipboard.pasteClipboard}
          onZoomIn={workspace.zoomIn}
          onZoomOut={workspace.zoomOut}
          onZoomReset={workspace.zoomReset}
          onClear={handleClearLayer}
          onOpenProject={persistence.openProjectFilePicker}
          onSaveProject={persistence.saveProjectFile}
          onOpenImport={() => setIsImportOpen(true)}
          onOpenExport={handleOpenExport}
          onOpenHelp={() => setIsHelpOpen(true)}
        />
      </header>

      <ToolOptionsBar
        activeTool={activeTool}
        brushSize={brushSize}
        pixelPerfect={pixelPerfect}
        ditherMode={ditherMode}
        shadeMode={shadeMode}
        shadeHueShift={shadeHueShift}
        shapeFillMode={shapeFillMode}
        selectionShape={selectionShape}
        symmetryMode={symmetryMode}
        outlineColor={outlineColor}
        outlineConnectivity={outlineConnectivity}
        canApplyAutoOutline={activeLayer.visible}
        canTransform={activeLayer.visible}
        canAdjustColor={activeLayer.visible}
        hasSelection={selection !== null}
        onSelectTool={handleSelectTool}
        onChangeBrushSize={handleChangeBrushSize}
        onTogglePixelPerfect={handleTogglePixelPerfect}
        onToggleDitherMode={handleToggleDitherMode}
        onChangeShadeMode={setShadeMode}
        onToggleShadeHueShift={handleToggleShadeHueShift}
        onChangeShapeFillMode={setShapeFillMode}
        onChangeSelectionShape={setSelectionShape}
        onCycleSymmetryMode={handleCycleSymmetryMode}
        onTransform={handleTransform}
        onOpenAdjustColor={handleOpenAdjustColor}
        onChangeOutlineColor={setOutlineColor}
        onApplyAutoOutline={handleApplyAutoOutline}
        onToggleOutlineConnectivity={handleToggleOutlineConnectivity}
      />

      <div className="app-workspace">
        <main className="canvas-stage-column">
          <DocumentTabBar
            documents={workspace.documents}
            activeDocumentId={activeDocument.id}
            onSelectDocument={splitView.selectDocument}
            onCreateDocument={handleCreateDocument}
            onCloseDocument={splitView.closeDocument}
            onRenameDocument={workspace.renameDocument}
            onReorderDocuments={workspace.reorderDocuments}
            onTabDragStart={splitView.setDraggingTabId}
            onTabDragEnd={() => splitView.setDraggingTabId(null)}
          />

          <CanvasSplitStage
            documents={workspace.documents}
            activeDocument={activeDocument}
            activeCompositedBuffer={compositedBuffer}
            splitLayout={splitView.splitLayout}
            draggingTabId={splitView.draggingTabId}
            toolOptions={toolOptions}
            selection={selection}
            onFocusPane={splitView.focusPane}
            onAssignPaneDocument={splitView.assignPaneDocument}
            onCloseSplitPane={splitView.closeSplitPane}
            onDropTabToSplit={splitView.dropTabToSplit}
            onMoveSplitPane={splitView.moveSplitPane}
            onCommitLayerBuffer={workspace.commitLayerBufferForDocument}
            onChangeSelection={setSelection}
            onCommitSelection={commitActiveSelection}
            onPickColor={setActiveColor}
            onHoverPoint={setHoverPoint}
            onZoomDocumentIn={workspace.zoomDocumentIn}
            onZoomDocumentOut={workspace.zoomDocumentOut}
          />

          <StatusBar
            dimensions={{ width: activeStack.width, height: activeStack.height }}
            activeLayerName={activeLayer.name}
            isActiveLayerVisible={activeLayer.visible}
            isActiveLayerAlphaLocked={activeLayer.alphaLock}
            activeTool={activeTool}
            brushSize={brushSize}
            pixelPerfect={pixelPerfect}
            ditherMode={ditherMode}
            shadeMode={shadeMode}
            selectionShape={selectionShape}
            shapeFillMode={shapeFillMode}
            symmetryMode={symmetryMode}
            hoverPoint={hoverPoint}
            hoveredColor={hoveredColor}
            selection={selection}
            saveStatusText={persistence.saveStatusText}
            saveStatusIsError={persistence.saveStatusIsError}
          />
        </main>

        <div className="app-sidebar">
          <LivePreviewPanel buffer={compositedBuffer} />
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
            canvasColors={canvasColors}
            customSwatches={customSwatches}
            hasSelection={selection !== null}
            canReplaceColor={activeLayer.visible}
            onSelectColor={setActiveColor}
            onSelectFavorite={handleSelectFavorite}
            onSaveFavorite={handleSaveFavorite}
            onResetFavorites={handleResetFavorites}
            onAddSwatch={addCustomSwatch}
            onReplaceColor={handleReplaceColor}
          />
          <LayersPanel
            stack={activeStack}
            onSelectLayer={handleSelectLayer}
            onAddLayer={() => {
              flushSelectionIfPresent();
              workspace.addNewLayer();
            }}
            onDuplicateLayer={(id) => {
              flushSelectionIfPresent();
              workspace.duplicateLayerById(id);
            }}
            onDeleteLayer={(id) => {
              setSelection(null);
              workspace.deleteLayerById(id);
            }}
            onRenameLayer={workspace.renameLayerById}
            onToggleVisibility={workspace.toggleLayerVisibility}
            onToggleAlphaLock={workspace.toggleLayerAlphaLock}
            onPreviewOpacity={workspace.previewLayerOpacity}
            onCommitOpacity={workspace.commitLayerOpacity}
            onMoveLayer={(id, dir) => {
              flushSelectionIfPresent();
              workspace.moveLayerById(id, dir);
            }}
            onMergeLayerDown={(id) => {
              flushSelectionIfPresent();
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

      <AdjustColorModal
        isOpen={isAdjustColorOpen}
        layerStack={activeStack}
        maskPoints={selection ? getTranslatedSelectionPoints(selection) : null}
        onClose={() => setIsAdjustColorOpen(false)}
        onApply={handleApplyHslAdjustment}
      />

      <ReferenceOverlayModal
        isOpen={isReferenceOpen}
        overlay={referenceOverlay}
        onClose={() => setIsReferenceOpen(false)}
        onChangeOverlay={setReferenceOverlay}
      />

      <HelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />

      <input
        ref={persistence.fileInputRef}
        type="file"
        accept=".pim.json,.json,application/json"
        style={{ display: 'none' }}
        aria-hidden="true"
        onChange={persistence.handleProjectFileSelected}
      />
    </div>
  );
}

export default App;
