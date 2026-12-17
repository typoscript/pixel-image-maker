import { useCallback, useMemo, useState } from 'react';
import { AdjustColorModal } from './components/AdjustColorModal';
import { CanvasSplitStage } from './components/CanvasSplitStage';
import { DocumentTabBar } from './components/DocumentTabBar';
import { ExportModal } from './components/ExportModal';
import { FreeTransformModal } from './components/FreeTransformModal';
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
import { applyFreeTransformToSelection } from './engine/freeTransform';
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
  GridPoint,
  HexColor,
  ImportDestination,
  PixelBuffer,
  PixelSelection,
} from './types';

type ActiveModal =
  | 'import'
  | 'export'
  | 'help'
  | 'adjust-color'
  | 'free-transform'
  | 'reference';

const COLOR_PAINTING_TOOLS: ReadonlySet<DrawingTool> = new Set([
  'pencil',
  'fill',
  'gradient',
  'line',
  'rectangle',
  'ellipse',
]);

export function App() {
  const [selection, setSelection] = useState<PixelSelection | null>(null);
  const [hoverPoint, setHoverPoint] = useState<GridPoint | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal | null>(null);
  const closeModal = useCallback(() => setActiveModal(null), []);

  const tools = useEditorToolState();
  const preferences = useEditorPreferences();
  const {
    customSwatches,
    addCustomSwatch,
    addCustomSwatches,
    clearCustomSwatches,
  } = useCustomSwatches();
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
    importFrameBuffers,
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

  const activatePencilTool = useCallback(() => {
    setActiveTool('pencil');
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
    setCustomBrush: tools.setCustomBrush,
    commitActiveLayerBuffer,
    cropCanvasToRect: cropToRect,
    activateSelectTool,
    activatePencilTool,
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

  const withSelectionFlush = useCallback(
    <Args extends unknown[]>(action: (...args: Args) => void) =>
      (...args: Args) => {
        flushSelectionIfPresent();
        action(...args);
      },
    [flushSelectionIfPresent],
  );

  const handleChangeDimensions = useMemo(
    () => withSelectionFlush(changeDimensions),
    [withSelectionFlush, changeDimensions],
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

  const handleImportFrames = useCallback(
    (
      frames: readonly PixelBuffer[],
      sourceFilename: string,
      detectedFps?: number,
      frameDurationsMs?: readonly (number | undefined)[],
    ) => {
      setSelection(null);
      const firstId = importFrameBuffers(frames, sourceFilename, frameDurationsMs);
      if (firstId) {
        syncCreatedDocument(firstId);
      }
      if (detectedFps !== undefined) {
        preferences.setAnimationFps(detectedFps);
      }
      const hasCustomDelays = Boolean(
        frameDurationsMs?.some((delay) => delay !== undefined),
      );
      showNotice(
        'info',
        detectedFps !== undefined
          ? `Imported ${frames.length} GIF frames (${hasCustomDelays ? 'per-frame timing' : `${detectedFps} FPS`}) · Press Alt+P to preview`
          : `Imported ${frames.length} sprite sheet frames as tabs · Press Alt+P to preview`,
      );
    },
    [importFrameBuffers, syncCreatedDocument, preferences, showNotice],
  );

  const handleOpenExport = useCallback(() => {
    flushSelectionIfPresent();
    setActiveModal('export');
  }, [flushSelectionIfPresent]);

  const handleOpenAdjustColor = useCallback(() => {
    if (!activeLayer.visible) {
      showNotice('error', 'Unhide the active layer before adjusting colors.');
      return;
    }
    if (selection && selection.floatingPixels !== null) {
      commitActiveSelection(selection);
    }
    setActiveModal('adjust-color');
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

  const handleOpenFreeTransform = useCallback(() => {
    if (!activeLayer.visible) {
      showNotice('error', 'Unhide the active layer before transforming.');
      return;
    }
    setActiveModal('free-transform');
  }, [activeLayer.visible, showNotice]);

  const handleApplyFreeTransformToSelection = useCallback(
    (nextSelection: PixelSelection, summary: string) => {
      activateSelectTool();
      setSelection(nextSelection);
      showNotice('info', summary);
    },
    [activateSelectTool, showNotice],
  );

  const handleApplyFreeTransformToLayer = useCallback(
    (nextBuffer: PixelBuffer, summary: string) => {
      commitActiveLayerBuffer(nextBuffer);
      showNotice('info', summary);
    },
    [commitActiveLayerBuffer, showNotice],
  );

  const handleToggleTransformAlgorithm = useCallback(() => {
    const nextAlgorithm =
      tools.transformAlgorithm === 'rotsprite' ? 'nearest' : 'rotsprite';
    tools.setTransformAlgorithm(nextAlgorithm);
    if (selection?.transform) {
      setSelection(
        applyFreeTransformToSelection(activeLayer.buffer, selection, {
          scaleX: selection.transform.scaleX,
          scaleY: selection.transform.scaleY,
          angleDeg: selection.transform.angleDeg,
          algorithm: nextAlgorithm,
        }),
      );
    }
  }, [tools, selection, activeLayer.buffer]);

  const layerActions = useMemo(
    () => ({
      select: withSelectionFlush(selectActiveLayer),
      add: withSelectionFlush(addNewLayer),
      duplicate: withSelectionFlush(duplicateLayerById),
      delete: (layerId: string) => {
        setSelection(null);
        deleteLayerById(layerId);
      },
      move: withSelectionFlush(moveLayerById),
      reorder: withSelectionFlush(reorderLayerById),
      mergeDown: withSelectionFlush(mergeLayerDownById),
      flatten: () => {
        flushSelectionIfPresent();
        flattenLayers();
        showNotice('info', 'Flattened visible layers');
      },
    }),
    [
      withSelectionFlush,
      selectActiveLayer,
      addNewLayer,
      duplicateLayerById,
      deleteLayerById,
      moveLayerById,
      reorderLayerById,
      mergeLayerDownById,
      flushSelectionIfPresent,
      flattenLayers,
      showNotice,
    ],
  );

  const isAnyModalOpen = activeModal !== null;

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

  const activeDocumentIndex =
    tools.onionSkinEnabled && workspace.documents.length > 1
      ? workspace.documents.findIndex((doc) => doc.id === activeDocument.id)
      : -1;
  const prevOnionSkinStack =
    activeDocumentIndex > 0
      ? workspace.documents[activeDocumentIndex - 1]?.history.present ?? null
      : null;
  const nextOnionSkinStack =
    activeDocumentIndex >= 0 && activeDocumentIndex < workspace.documents.length - 1
      ? workspace.documents[activeDocumentIndex + 1]?.history.present ?? null
      : null;

  const prevOnionSkinBuffer = useMemo<PixelBuffer | null>(
    () => (prevOnionSkinStack ? compositeLayers(prevOnionSkinStack) : null),
    [prevOnionSkinStack],
  );
  const nextOnionSkinBuffer = useMemo<PixelBuffer | null>(
    () => (nextOnionSkinStack ? compositeLayers(nextOnionSkinStack) : null),
    [nextOnionSkinStack],
  );

  const onionSkinOverlay = useMemo<CanvasOnionSkinOverlay | null>(() => {
    if (!prevOnionSkinBuffer && !nextOnionSkinBuffer) {
      return null;
    }
    return {
      previousBuffer: prevOnionSkinBuffer,
      nextBuffer: nextOnionSkinBuffer,
    };
  }, [prevOnionSkinBuffer, nextOnionSkinBuffer]);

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
    hasCustomBrush: tools.customBrush !== null,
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
    onInvertSelection: edits.invertSelectionAction,
    onCaptureBrushFromSelection: edits.captureBrushFromSelectionAction,
    onClearCustomBrush: tools.clearCustomBrush,
    onCopy: pixelClipboard.copySelection,
    onCut: pixelClipboard.cutSelection,
    onNudgeSelection: edits.nudgeSelection,
    onCommitSelection: () => commitActiveSelection(selection),
    onCancelSelection: edits.clearSelection,
    onDeleteSelection: edits.deleteSelection,
    onCropToSelection: edits.cropToSelectionAction,
    onApplyAutoOutline: edits.applyAutoOutlineAction,
    onTransform: edits.transformAction,
    onOpenFreeTransform: handleOpenFreeTransform,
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
    onOpenHelp: () => setActiveModal('help'),
  });

  const canvasColors = useMemo(
    () => extractPaletteFromBuffer(compositedBuffer),
    [compositedBuffer],
  );

  const hoveredColor = hoverPoint
    ? getPixel(compositedBuffer, hoverPoint.x, hoverPoint.y)
    : null;

  const isSidebarHidden = preferences.isCompactViewport
    ? !preferences.isMobileDrawerOpen
    : preferences.isSidebarCollapsed;
  const shouldRenderSidebar = !isSidebarHidden;
  const canUndoHistory = canUndo(activeDocument.history);
  const canRedoHistory = canRedo(activeDocument.history);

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
          <div className="app-brand-text">
            <h1 className="app-title">Pixel Image Maker</h1>
            <p className="app-subtitle">Crisp Pixel Art &amp; Icon Editor</p>
          </div>
        </div>

        <Toolbar
          theme={preferences.theme}
          isSidebarCollapsed={isSidebarHidden}
          canCopyCut={activeLayer.visible}
          canPaste={activeLayer.visible && pixelClipboard.hasClipboard}
          showGrid={tools.showGrid}
          majorGridInterval={tools.majorGridInterval}
          onionSkinEnabled={tools.onionSkinEnabled}
          canUseOnionSkin={workspace.documents.length > 1}
          hasReferenceOverlay={tools.referenceOverlay !== null}
          isReferenceOverlayVisible={Boolean(tools.referenceOverlay?.visible)}
          canUndo={canUndoHistory}
          canRedo={canRedoHistory}
          zoom={zoom}
          canZoomIn={activeDocument.zoomIndex < ZOOM_STEPS.length - 1}
          canZoomOut={activeDocument.zoomIndex > 0}
          onToggleTheme={preferences.toggleTheme}
          onToggleSidebar={preferences.toggleSidebar}
          onToggleGrid={tools.toggleGrid}
          onCycleMajorGrid={tools.cycleMajorGridInterval}
          onToggleOnionSkin={tools.toggleOnionSkin}
          onOpenReferenceOverlay={() => setActiveModal('reference')}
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
          onOpenImport={() => setActiveModal('import')}
          onOpenExport={handleOpenExport}
          onOpenHelp={() => setActiveModal('help')}
        />
      </header>

      <ToolOptionsBar
        activeTool={activeTool}
        brushSize={tools.brushSize}
        brushShape={tools.brushShape}
        customBrush={tools.customBrush}
        pixelPerfect={tools.pixelPerfect}
        ditherMode={tools.ditherMode}
        ditherPattern={tools.ditherPattern}
        shadeMode={tools.shadeMode}
        shadeHueShift={tools.shadeHueShift}
        shapeFillMode={tools.shapeFillMode}
        selectionShape={tools.selectionShape}
        selectionCombineMode={tools.selectionCombineMode}
        contiguous={tools.contiguous}
        transformAlgorithm={tools.transformAlgorithm}
        gradientType={tools.gradientType}
        gradientDither={tools.gradientDither}
        gradientToTransparent={tools.gradientToTransparent}
        symmetryMode={tools.symmetryMode}
        outlineColor={tools.outlineColor}
        outlineConnectivity={tools.outlineConnectivity}
        canApplyAutoOutline={activeLayer.visible}
        canTransform={activeLayer.visible}
        canAdjustColor={activeLayer.visible}
        hasSelection={selection !== null}
        onSelectTool={handleSelectTool}
        onChangeBrushSize={tools.changeBrushSize}
        onToggleBrushShape={tools.toggleBrushShape}
        onClearCustomBrush={tools.clearCustomBrush}
        onTogglePixelPerfect={tools.togglePixelPerfect}
        onToggleDitherMode={tools.toggleDitherMode}
        onCycleDitherPattern={tools.cycleDitherPattern}
        onChangeShadeMode={tools.setShadeMode}
        onToggleShadeHueShift={tools.toggleShadeHueShift}
        onChangeShapeFillMode={tools.setShapeFillMode}
        onChangeSelectionShape={tools.setSelectionShape}
        onChangeSelectionCombineMode={tools.setSelectionCombineMode}
        onInvertSelection={edits.invertSelectionAction}
        onCaptureBrushFromSelection={edits.captureBrushFromSelectionAction}
        onToggleContiguous={tools.toggleContiguous}
        onToggleTransformAlgorithm={handleToggleTransformAlgorithm}
        onChangeGradientType={tools.setGradientType}
        onChangeGradientDither={tools.setGradientDither}
        onToggleGradientToTransparent={tools.toggleGradientToTransparent}
        onCycleSymmetryMode={tools.cycleSymmetryMode}
        onTransform={edits.transformAction}
        onOpenFreeTransform={handleOpenFreeTransform}
        onCropToSelection={edits.cropToSelectionAction}
        onOpenAdjustColor={handleOpenAdjustColor}
        onChangeOutlineColor={tools.setOutlineColor}
        onApplyAutoOutline={edits.applyAutoOutlineAction}
        onToggleOutlineConnectivity={tools.toggleOutlineConnectivity}
      />

      <div
        className={`app-workspace ${isSidebarHidden ? 'is-sidebar-collapsed' : ''}`.trim()}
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
            brushShape={tools.brushShape}
            customBrush={tools.customBrush}
            pixelPerfect={tools.pixelPerfect}
            ditherMode={tools.ditherMode}
            ditherPattern={tools.ditherPattern}
            shadeMode={tools.shadeMode}
            selectionShape={tools.selectionShape}
            selectionCombineMode={tools.selectionCombineMode}
            contiguous={tools.contiguous}
            gradientType={tools.gradientType}
            gradientDither={tools.gradientDither}
            gradientToTransparent={tools.gradientToTransparent}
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

        {preferences.isCompactViewport && preferences.isMobileDrawerOpen && (
          <div
            className="mobile-drawer-backdrop"
            aria-hidden="true"
            onClick={preferences.closeMobileDrawer}
          />
        )}

        {shouldRenderSidebar && (
          <aside
            className={`app-sidebar ${preferences.isCompactViewport ? 'is-mobile-drawer' : ''}`.trim()}
            aria-label="Editor Inspector Panels"
          >
            {preferences.isCompactViewport && (
              <div className="mobile-drawer-header">
                <span className="mobile-drawer-title">Inspector &amp; Palette</span>
                <button
                  type="button"
                  className="mobile-drawer-close"
                  aria-label="Close Inspector Panel"
                  onClick={preferences.closeMobileDrawer}
                >
                  Done
                </button>
              </div>
            )}
            <LivePreviewPanel
              buffer={compositedBuffer}
              documents={workspace.documents}
              activeDocumentId={activeDocument.id}
              scale={preferences.previewScale}
              isTiled={preferences.isPreviewTiled}
              animationFps={preferences.animationFps}
              animationDirection={preferences.animationDirection}
              isAnimationPlaying={preferences.isAnimationPlaying}
              canWrapLayer={activeLayer.visible}
              onChangeScale={preferences.setPreviewScale}
              onZoomIn={preferences.previewZoomIn}
              onZoomOut={preferences.previewZoomOut}
              onToggleTiled={handleTogglePreviewTiled}
              onChangeAnimationFps={preferences.setAnimationFps}
              onCycleAnimationDirection={preferences.cycleAnimationDirection}
              onToggleAnimationPlaying={handleToggleAnimationPlaying}
              onStopAnimation={preferences.stopAnimation}
              onSelectDocument={splitView.selectDocument}
              onChangeDocumentFrameDuration={workspace.setDocumentFrameDuration}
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
              onAddSwatches={addCustomSwatches}
              onClearCustomSwatches={clearCustomSwatches}
              onReplaceColor={edits.replaceColorAction}
            />
            <LayersPanel
              stack={activeStack}
              onSelectLayer={layerActions.select}
              onAddLayer={layerActions.add}
              onDuplicateLayer={layerActions.duplicate}
              onDeleteLayer={layerActions.delete}
              onRenameLayer={workspace.renameLayerById}
              onToggleVisibility={workspace.toggleLayerVisibility}
              onSoloLayer={workspace.soloLayerById}
              onToggleAlphaLock={workspace.toggleLayerAlphaLock}
              onChangeBlendMode={workspace.changeLayerBlendMode}
              onPreviewOpacity={workspace.previewLayerOpacity}
              onCommitOpacity={workspace.commitLayerOpacity}
              onMoveLayer={layerActions.move}
              onReorderLayer={layerActions.reorder}
              onMergeLayerDown={layerActions.mergeDown}
              onFlattenLayers={layerActions.flatten}
            />
          </aside>
        )}
      </div>

      {preferences.isCompactViewport && (
        <nav className="mobile-bottom-dock" aria-label="Quick Mobile Controls">
          <div className="mobile-dock-group">
            <button
              type="button"
              className="mobile-dock-color-btn"
              aria-label={`Active color ${activeColor}, open Color Palette`}
              onClick={preferences.openMobileDrawer}
            >
              <span
                className="mobile-dock-swatch"
                style={{ backgroundColor: activeColor }}
                aria-hidden="true"
              />
              <span className="mobile-dock-hex">{activeColor.toUpperCase()}</span>
            </button>
            <button
              type="button"
              className="mobile-dock-btn"
              title="Swap Foreground & Background Colors"
              aria-label="Swap Foreground and Background Colors"
              onClick={tools.swapColors}
            >
              <span
                className="mobile-dock-swatch is-small"
                style={{ backgroundColor: tools.secondaryColor }}
                aria-hidden="true"
              />
              Swap
            </button>
          </div>

          <div className="mobile-dock-group">
            <button
              type="button"
              className="mobile-dock-btn"
              disabled={!canUndoHistory}
              aria-label="Undo"
              onClick={handleUndo}
            >
              Undo
            </button>
            <button
              type="button"
              className="mobile-dock-btn"
              disabled={!canRedoHistory}
              aria-label="Redo"
              onClick={handleRedo}
            >
              Redo
            </button>
            <button
              type="button"
              className={`mobile-dock-btn is-accent ${preferences.isMobileDrawerOpen ? 'is-active' : ''}`}
              aria-expanded={preferences.isMobileDrawerOpen}
              aria-label="Toggle Inspector Panel (Palette, Size, Layers)"
              onClick={preferences.toggleSidebar}
            >
              Panels ({activeStack.layers.length})
            </button>
          </div>
        </nav>
      )}

      <ImportModal
        isOpen={activeModal === 'import'}
        currentDimensions={{ width: activeStack.width, height: activeStack.height }}
        onClose={closeModal}
        onImport={handleImportBuffer}
        onImportFrames={handleImportFrames}
      />

      <ExportModal
        isOpen={activeModal === 'export'}
        buffer={compositedBuffer}
        documentName={activeDocument.name}
        documents={workspace.documents}
        initialAnimationFps={preferences.animationFps}
        initialAnimationDirection={preferences.animationDirection}
        onClose={closeModal}
      />

      <AdjustColorModal
        isOpen={activeModal === 'adjust-color'}
        layerStack={activeStack}
        maskPoints={selection ? getTranslatedSelectionPoints(selection) : null}
        onClose={closeModal}
        onApply={handleApplyHslAdjustment}
      />

      <FreeTransformModal
        isOpen={activeModal === 'free-transform'}
        layerStack={activeStack}
        selection={selection}
        defaultAlgorithm={tools.transformAlgorithm}
        onClose={closeModal}
        onChangeDefaultAlgorithm={tools.setTransformAlgorithm}
        onApplyToSelection={handleApplyFreeTransformToSelection}
        onApplyToLayer={handleApplyFreeTransformToLayer}
      />

      <ReferenceOverlayModal
        isOpen={activeModal === 'reference'}
        overlay={tools.referenceOverlay}
        onClose={closeModal}
        onChangeOverlay={tools.setReferenceOverlay}
      />

      <HelpModal isOpen={activeModal === 'help'} onClose={closeModal} />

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
