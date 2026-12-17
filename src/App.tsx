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
import { canRedo, canUndo } from './engine/history';
import { compositeLayers } from './engine/layers';
import { extractPaletteFromBuffer } from './engine/paletteTools';
import { getPixel } from './engine/pixelBuffer';
import {
  commitSelectionToBuffer,
  getTranslatedSelectionPoints,
} from './engine/selection';
import { useCustomSwatches } from './hooks/useCustomSwatches';
import { useEditorPreferences } from './hooks/useEditorPreferences';
import { useEditorShortcuts } from './hooks/useEditorShortcuts';
import { useEditorToolState } from './hooks/useEditorToolState';
import { useFavoriteColors } from './hooks/useFavoriteColors';
import { usePixelClipboard } from './hooks/usePixelClipboard';
import { useProjectPersistence } from './hooks/useProjectPersistence';
import { useSelectionAndEditActions } from './hooks/useSelectionAndEditActions';
import { useSplitView } from './hooks/useSplitView';
import { useStatusNotice } from './hooks/useStatusNotice';
import { useWorkspaceDocuments } from './hooks/useWorkspaceDocuments';
import type {
  CanvasOnionSkinOverlay,
  DrawingTool,
  GridDimensions,
  GridPoint,
  HexColor,
  ImportDestination,
  PixelBuffer,
  PixelSelection,
  ResizeAnchor,
} from './types';

const COLOR_PAINTING_TOOLS: ReadonlySet<DrawingTool> = new Set([
  'pencil',
  'fill',
  'line',
  'rectangle',
  'ellipse',
]);

export function App() {
  const [selection, setSelection] = useState<PixelSelection | null>(null);
  const [hoverPoint, setHoverPoint] = useState<GridPoint | null>(null);
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);
  const [isAdjustColorOpen, setIsAdjustColorOpen] = useState<boolean>(false);
  const [isReferenceOpen, setIsReferenceOpen] = useState<boolean>(false);

  const tools = useEditorToolState();
  const preferences = useEditorPreferences();
  const { customSwatches, addCustomSwatch } = useCustomSwatches();
  const { notice, showNotice } = useStatusNotice();

  const {
    activeTool,
    activeColor,
    setActiveTool,
    setActiveColor,
    recordRecentColor,
  } = tools;

  const clearTransientOverlay = useCallback(() => {
    setHoverPoint(null);
    setSelection(null);
  }, []);

  const workspace = useWorkspaceDocuments(clearTransientOverlay);
  const {
    activeDocument,
    activeStack,
    activeLayer,
    compositedBuffer,
    commitActiveLayerBuffer,
    commitLayerBufferForDocument,
    createDocument,
    duplicateDocument,
    undo,
    redo,
    clearLayer,
    changeDimensions,
    cropToRect,
    importBuffer,
    selectActiveLayer,
    addNewLayer,
    duplicateLayerById,
    deleteLayerById,
    moveLayerById,
    reorderLayerById,
    mergeLayerDownById,
    flattenLayers,
  } = workspace;
  const zoom = ZOOM_STEPS[activeDocument.zoomIndex] ?? 1;

  const handleSelectDiscreteColor = useCallback(
    (color: HexColor) => {
      setActiveColor(color);
      recordRecentColor(color);
    },
    [setActiveColor, recordRecentColor],
  );

  const {
    favoriteColors,
    lastSavedSlot: lastSavedFavoriteSlot,
    isDefaultFavorites,
    selectFavorite: handleSelectFavorite,
    saveFavorite: handleSaveFavorite,
    resetFavorites: handleResetFavorites,
  } = useFavoriteColors(activeColor, handleSelectDiscreteColor);

  const handleCommitLayerBuffer = useCallback(
    (documentId: string, nextBuffer: PixelBuffer) => {
      commitLayerBufferForDocument(documentId, nextBuffer);
      if (COLOR_PAINTING_TOOLS.has(activeTool)) {
        recordRecentColor(activeColor);
      }
    },
    [commitLayerBufferForDocument, activeTool, activeColor, recordRecentColor],
  );

  const activateSelectTool = useCallback(() => {
    setActiveTool('select');
  }, [setActiveTool]);

  const edits = useSelectionAndEditActions({
    documents: workspace.documents,
    activeDocumentId: activeDocument.id,
    activeStack,
    activeLayer,
    selection,
    outlineColor: tools.outlineColor,
    outlineConnectivity: tools.outlineConnectivity,
    setSelection,
    commitActiveLayerBuffer,
    cropCanvasToRect: cropToRect,
    activateSelectTool,
    showNotice,
  });
  const { commitActiveSelection, flushSelectionIfPresent } = edits;

  const splitView = useSplitView({
    activeDocumentId: activeDocument.id,
    onBeforeFocusChange: flushSelectionIfPresent,
    onSelectWorkspaceDocument: workspace.selectDocument,
    onCloseWorkspaceDocument: workspace.closeDocument,
    onPrevWorkspaceDocument: workspace.prevDocument,
    onNextWorkspaceDocument: workspace.nextDocument,
  });
  const { syncCreatedDocument } = splitView;

  const persistence = useProjectPersistence({
    documents: workspace.documents,
    activeDocumentId: activeDocument.id,
    activeDocumentName: activeDocument.name,
    splitLayout: splitView.splitLayout,
    notice,
    showNotice,
    restoreWorkspace: workspace.restoreWorkspace,
    restoreSplitLayout: splitView.restoreSplitLayout,
    onBeforeProjectLoad: edits.clearSelection,
    prepareDocumentsForSave: edits.prepareDocumentsForSave,
  });

  // --- Tool & Workspace Transitions ---

  const handleSelectTool = useCallback(
    (nextTool: DrawingTool) => {
      if (nextTool !== 'select' && selection) {
        commitActiveSelection(selection);
      }
      setActiveTool(nextTool);
    },
    [selection, commitActiveSelection, setActiveTool],
  );

  const handleCreateDocument = useCallback(() => {
    flushSelectionIfPresent();
    const createdId = createDocument();
    syncCreatedDocument(createdId);
  }, [flushSelectionIfPresent, createDocument, syncCreatedDocument]);

  const handleDuplicateDocument = useCallback(
    (sourceDocumentId: string) => {
      let committedActiveBuffer: PixelBuffer | undefined;
      if (selection && sourceDocumentId === activeDocument.id) {
        const committed = commitSelectionToBuffer(activeLayer.buffer, selection);
        if (committed.changed) {
          committedActiveBuffer = committed.buffer;
        }
      }
      flushSelectionIfPresent();
      const createdId = duplicateDocument(sourceDocumentId, committedActiveBuffer);
      syncCreatedDocument(createdId);
      const sourceDoc = workspace.documents.find(
        (doc) => doc.id === sourceDocumentId,
      );
      showNotice(
        'info',
        sourceDoc ? `Duplicated "${sourceDoc.name}"` : 'Duplicated canvas tab',
      );
    },
    [
      selection,
      activeDocument.id,
      activeLayer.buffer,
      flushSelectionIfPresent,
      duplicateDocument,
      syncCreatedDocument,
      workspace.documents,
      showNotice,
    ],
  );

  const handleDuplicateActiveDocument = useCallback(() => {
    handleDuplicateDocument(activeDocument.id);
  }, [handleDuplicateDocument, activeDocument.id]);

  const handleUndo = useCallback(() => {
    setSelection(null);
    undo();
  }, [undo]);

  const handleRedo = useCallback(() => {
    setSelection(null);
    redo();
  }, [redo]);

  const handleClearLayer = useCallback(() => {
    if (activeLayer.alphaLock) {
      showNotice(
        'error',
        'Disable Alpha Lock on this layer before clearing.',
      );
      return;
    }
    setSelection(null);
    clearLayer();
  }, [activeLayer.alphaLock, showNotice, clearLayer]);

  const handleChangeDimensions = useCallback(
    (dimensions: GridDimensions, anchor: ResizeAnchor) => {
      flushSelectionIfPresent();
      changeDimensions(dimensions, anchor);
    },
    [flushSelectionIfPresent, changeDimensions],
  );

  const handleImportBuffer = useCallback(
    (
      importedBuffer: PixelBuffer,
      destination: ImportDestination,
      sourceFilename: string,
    ) => {
      setSelection(null);
      const createdId = importBuffer(
        importedBuffer,
        destination,
        sourceFilename,
      );
      if (createdId) {
        syncCreatedDocument(createdId);
      }
    },
    [importBuffer, syncCreatedDocument],
  );

  const handleOpenExport = useCallback(() => {
    flushSelectionIfPresent();
    setIsExportOpen(true);
  }, [flushSelectionIfPresent]);

  const handleOpenAdjustColor = useCallback(() => {
    if (!activeLayer.visible) {
      showNotice('error', 'Unhide the active layer before adjusting colors.');
      return;
    }
    if (selection && selection.floatingPixels !== null) {
      commitActiveSelection(selection);
    }
    setIsAdjustColorOpen(true);
  }, [activeLayer.visible, selection, commitActiveSelection, showNotice]);

  const handleApplyHslAdjustment = useCallback(
    (adjustedBuffer: PixelBuffer, adjustedCount: number) => {
      commitActiveLayerBuffer(adjustedBuffer);
      showNotice(
        'info',
        `Adjusted HSL for ${adjustedCount} px (${selection ? 'selection' : 'layer'})`,
      );
    },
    [commitActiveLayerBuffer, showNotice, selection],
  );

  const handleSelectLayer = useCallback(
    (layerId: string) => {
      flushSelectionIfPresent();
      selectActiveLayer(layerId);
    },
    [flushSelectionIfPresent, selectActiveLayer],
  );

  const handleAddLayer = useCallback(() => {
    flushSelectionIfPresent();
    addNewLayer();
  }, [flushSelectionIfPresent, addNewLayer]);

  const handleDuplicateLayer = useCallback(
    (layerId: string) => {
      flushSelectionIfPresent();
      duplicateLayerById(layerId);
    },
    [flushSelectionIfPresent, duplicateLayerById],
  );

  const handleDeleteLayer = useCallback(
    (layerId: string) => {
      setSelection(null);
      deleteLayerById(layerId);
    },
    [deleteLayerById],
  );

  const handleMoveLayer = useCallback(
    (layerId: string, dir: 'up' | 'down') => {
      flushSelectionIfPresent();
      moveLayerById(layerId, dir);
    },
    [flushSelectionIfPresent, moveLayerById],
  );

  const handleReorderLayer = useCallback(
    (src: string, target: string, pos: 'above' | 'below') => {
      flushSelectionIfPresent();
      reorderLayerById(src, target, pos);
    },
    [flushSelectionIfPresent, reorderLayerById],
  );

  const handleMergeLayerDown = useCallback(
    (layerId: string) => {
      flushSelectionIfPresent();
      mergeLayerDownById(layerId);
    },
    [flushSelectionIfPresent, mergeLayerDownById],
  );

  const handleFlattenLayers = useCallback(() => {
    flushSelectionIfPresent();
    flattenLayers();
    showNotice('info', 'Flattened visible layers');
  }, [flushSelectionIfPresent, flattenLayers, showNotice]);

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
    onCommitActiveLayerBuffer: commitActiveLayerBuffer,
    onChangeSelection: setSelection,
    onActivateSelectTool: activateSelectTool,
    onNotify: showNotice,
  });

  const { togglePreviewTiled, toggleAnimationPlaying } = preferences;
  const handleTogglePreviewTiled = useCallback(() => {
    togglePreviewTiled(Math.max(activeStack.width, activeStack.height));
  }, [togglePreviewTiled, activeStack.width, activeStack.height]);

  const handleToggleAnimationPlaying = useCallback(() => {
    if (workspace.documents.length > 1) {
      toggleAnimationPlaying();
    }
  }, [workspace.documents.length, toggleAnimationPlaying]);

  const onionSkinOverlay = useMemo<CanvasOnionSkinOverlay | null>(() => {
    if (!tools.onionSkinEnabled || workspace.documents.length <= 1) {
      return null;
    }
    const activeIndex = workspace.documents.findIndex(
      (doc) => doc.id === activeDocument.id,
    );
    if (activeIndex === -1) {
      return null;
    }
    const prevDoc = workspace.documents[activeIndex - 1];
    const nextDoc = workspace.documents[activeIndex + 1];
    const previousBuffer = prevDoc ? compositeLayers(prevDoc.history.present) : null;
    const nextBuffer = nextDoc ? compositeLayers(nextDoc.history.present) : null;
    if (!previousBuffer && !nextBuffer) {
      return null;
    }
    return {
      previousBuffer,
      nextBuffer,
    };
  }, [tools.onionSkinEnabled, workspace.documents, activeDocument.id]);

  const canvasToolOptions = useMemo(
    () =>
      onionSkinOverlay
        ? { ...tools.toolOptions, onionSkinOverlay }
        : tools.toolOptions,
    [tools.toolOptions, onionSkinOverlay],
  );

  useEditorShortcuts({
    disabled: isAnyModalOpen,
    hasSelection: selection !== null,
    onUndo: handleUndo,
    onRedo: handleRedo,
    onZoomIn: workspace.zoomIn,
    onZoomOut: workspace.zoomOut,
    onZoomReset: workspace.zoomReset,
    onPreviewZoomIn: preferences.previewZoomIn,
    onPreviewZoomOut: preferences.previewZoomOut,
    onPreviewZoomReset: preferences.previewZoomReset,
    onTogglePreviewTiled: handleTogglePreviewTiled,
    onToggleOnionSkin: tools.toggleOnionSkin,
    onToggleAnimationPlaying: handleToggleAnimationPlaying,
    onSelectTool: handleSelectTool,
    onSelectAll: edits.selectAll,
    onCopy: pixelClipboard.copySelection,
    onCut: pixelClipboard.cutSelection,
    onNudgeSelection: edits.nudgeSelection,
    onCommitSelection: () => commitActiveSelection(selection),
    onCancelSelection: edits.clearSelection,
    onDeleteSelection: edits.deleteSelection,
    onCropToSelection: edits.cropToSelectionAction,
    onApplyAutoOutline: edits.applyAutoOutlineAction,
    onTransform: edits.transformAction,
    onSwapColors: tools.swapColors,
    onCycleSymmetryMode: tools.cycleSymmetryMode,
    onDecreaseBrushSize: tools.decreaseBrushSize,
    onIncreaseBrushSize: tools.increaseBrushSize,
    onTogglePixelPerfect: tools.togglePixelPerfect,
    onToggleDitherMode: tools.toggleDitherMode,
    onSaveProject: persistence.saveProjectFile,
    onOpenAdjustColor: handleOpenAdjustColor,
    onSelectFavorite: handleSelectFavorite,
    onSaveFavorite: handleSaveFavorite,
    onPrevDocument: splitView.prevDocumentOrPane,
    onNextDocument: splitView.nextDocumentOrPane,
    onNewDocument: handleCreateDocument,
    onDuplicateDocument: handleDuplicateActiveDocument,
    onCycleMajorGrid: tools.cycleMajorGridInterval,
    onToggleSidebar: preferences.toggleSidebar,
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
          theme={preferences.theme}
          isSidebarCollapsed={preferences.isSidebarCollapsed}
          canCopyCut={activeLayer.visible}
          canPaste={activeLayer.visible && pixelClipboard.hasClipboard}
          showGrid={tools.showGrid}
          majorGridInterval={tools.majorGridInterval}
          onionSkinEnabled={tools.onionSkinEnabled}
          canUseOnionSkin={workspace.documents.length > 1}
          hasReferenceOverlay={tools.referenceOverlay !== null}
          isReferenceOverlayVisible={Boolean(tools.referenceOverlay?.visible)}
          canUndo={canUndo(activeDocument.history)}
          canRedo={canRedo(activeDocument.history)}
          zoom={zoom}
          canZoomIn={activeDocument.zoomIndex < ZOOM_STEPS.length - 1}
          canZoomOut={activeDocument.zoomIndex > 0}
          onToggleTheme={preferences.toggleTheme}
          onToggleSidebar={preferences.toggleSidebar}
          onToggleGrid={tools.toggleGrid}
          onCycleMajorGrid={tools.cycleMajorGridInterval}
          onToggleOnionSkin={tools.toggleOnionSkin}
          onOpenReferenceOverlay={() => setIsReferenceOpen(true)}
          onToggleReferenceOverlayVisibility={tools.toggleReferenceVisibility}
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
        brushSize={tools.brushSize}
        pixelPerfect={tools.pixelPerfect}
        ditherMode={tools.ditherMode}
        shadeMode={tools.shadeMode}
        shadeHueShift={tools.shadeHueShift}
        shapeFillMode={tools.shapeFillMode}
        selectionShape={tools.selectionShape}
        symmetryMode={tools.symmetryMode}
        outlineColor={tools.outlineColor}
        outlineConnectivity={tools.outlineConnectivity}
        canApplyAutoOutline={activeLayer.visible}
        canTransform={activeLayer.visible}
        canAdjustColor={activeLayer.visible}
        hasSelection={selection !== null}
        onSelectTool={handleSelectTool}
        onChangeBrushSize={tools.changeBrushSize}
        onTogglePixelPerfect={tools.togglePixelPerfect}
        onToggleDitherMode={tools.toggleDitherMode}
        onChangeShadeMode={tools.setShadeMode}
        onToggleShadeHueShift={tools.toggleShadeHueShift}
        onChangeShapeFillMode={tools.setShapeFillMode}
        onChangeSelectionShape={tools.setSelectionShape}
        onCycleSymmetryMode={tools.cycleSymmetryMode}
        onTransform={edits.transformAction}
        onCropToSelection={edits.cropToSelectionAction}
        onOpenAdjustColor={handleOpenAdjustColor}
        onChangeOutlineColor={tools.setOutlineColor}
        onApplyAutoOutline={edits.applyAutoOutlineAction}
        onToggleOutlineConnectivity={tools.toggleOutlineConnectivity}
      />

      <div
        className={`app-workspace ${preferences.isSidebarCollapsed ? 'is-sidebar-collapsed' : ''}`.trim()}
      >
        <main className="canvas-stage-column">
          <DocumentTabBar
            documents={workspace.documents}
            activeDocumentId={activeDocument.id}
            onSelectDocument={splitView.selectDocument}
            onCreateDocument={handleCreateDocument}
            onDuplicateDocument={handleDuplicateDocument}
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
            toolOptions={canvasToolOptions}
            selection={selection}
            onFocusPane={splitView.focusPane}
            onAssignPaneDocument={splitView.assignPaneDocument}
            onCloseSplitPane={splitView.closeSplitPane}
            onDropTabToSplit={splitView.dropTabToSplit}
            onMoveSplitPane={splitView.moveSplitPane}
            onCommitLayerBuffer={handleCommitLayerBuffer}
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
            brushSize={tools.brushSize}
            pixelPerfect={tools.pixelPerfect}
            ditherMode={tools.ditherMode}
            shadeMode={tools.shadeMode}
            selectionShape={tools.selectionShape}
            shapeFillMode={tools.shapeFillMode}
            symmetryMode={tools.symmetryMode}
            majorGridInterval={tools.majorGridInterval}
            hoverPoint={hoverPoint}
            hoveredColor={hoveredColor}
            selection={selection}
            saveStatusText={persistence.saveStatusText}
            saveStatusIsError={persistence.saveStatusIsError}
          />
        </main>

        {!preferences.isSidebarCollapsed && (
          <div className="app-sidebar">
            <LivePreviewPanel
              buffer={compositedBuffer}
              documents={workspace.documents}
              activeDocumentId={activeDocument.id}
              scale={preferences.previewScale}
              isTiled={preferences.isPreviewTiled}
              animationFps={preferences.animationFps}
              isAnimationPlaying={preferences.isAnimationPlaying}
              canWrapLayer={activeLayer.visible}
              onChangeScale={preferences.setPreviewScale}
              onZoomIn={preferences.previewZoomIn}
              onZoomOut={preferences.previewZoomOut}
              onToggleTiled={handleTogglePreviewTiled}
              onChangeAnimationFps={preferences.setAnimationFps}
              onToggleAnimationPlaying={handleToggleAnimationPlaying}
              onStopAnimation={preferences.stopAnimation}
              onSelectDocument={splitView.selectDocument}
              onWrapOffset={edits.wrapOffsetAction}
            />
            <SizeSelector
              dimensions={{ width: activeStack.width, height: activeStack.height }}
              onChangeDimensions={handleChangeDimensions}
            />
            <PalettePanel
              activeColor={activeColor}
              secondaryColor={tools.secondaryColor}
              recentColors={tools.recentColors}
              favoriteColors={favoriteColors}
              lastSavedFavoriteSlot={lastSavedFavoriteSlot}
              isDefaultFavorites={isDefaultFavorites}
              swatches={DEFAULT_SWATCHES}
              canvasColors={canvasColors}
              customSwatches={customSwatches}
              hasSelection={selection !== null}
              canReplaceColor={activeLayer.visible}
              onSelectColor={setActiveColor}
              onSelectSecondaryColor={tools.setSecondaryColor}
              onSwapColors={tools.swapColors}
              onResetDefaultColors={tools.resetDefaultColors}
              onCommitRecentColor={recordRecentColor}
              onSelectFavorite={handleSelectFavorite}
              onSaveFavorite={handleSaveFavorite}
              onResetFavorites={handleResetFavorites}
              onAddSwatch={addCustomSwatch}
              onReplaceColor={edits.replaceColorAction}
            />
            <LayersPanel
              stack={activeStack}
              onSelectLayer={handleSelectLayer}
              onAddLayer={handleAddLayer}
              onDuplicateLayer={handleDuplicateLayer}
              onDeleteLayer={handleDeleteLayer}
              onRenameLayer={workspace.renameLayerById}
              onToggleVisibility={workspace.toggleLayerVisibility}
              onSoloLayer={workspace.soloLayerById}
              onToggleAlphaLock={workspace.toggleLayerAlphaLock}
              onPreviewOpacity={workspace.previewLayerOpacity}
              onCommitOpacity={workspace.commitLayerOpacity}
              onMoveLayer={handleMoveLayer}
              onReorderLayer={handleReorderLayer}
              onMergeLayerDown={handleMergeLayerDown}
              onFlattenLayers={handleFlattenLayers}
            />
          </div>
        )}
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
        documents={workspace.documents}
        initialAnimationFps={preferences.animationFps}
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
        overlay={tools.referenceOverlay}
        onClose={() => setIsReferenceOpen(false)}
        onChangeOverlay={tools.setReferenceOverlay}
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
