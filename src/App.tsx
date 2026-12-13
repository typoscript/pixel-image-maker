import { useCallback, useMemo, useRef, useState } from 'react';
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
import { extractPaletteFromBuffer } from './engine/paletteTools';
import { getPixel } from './engine/pixelBuffer';
import { getTranslatedSelectionPoints } from './engine/selection';
import { useCustomSwatches } from './hooks/useCustomSwatches';
import { useEditorPreferences } from './hooks/useEditorPreferences';
import { useEditorShortcuts } from './hooks/useEditorShortcuts';
import { useEditorToolState } from './hooks/useEditorToolState';
import { useFavoriteColors } from './hooks/useFavoriteColors';
import { usePixelClipboard } from './hooks/usePixelClipboard';
import { useProjectPersistence } from './hooks/useProjectPersistence';
import { useSelectionAndEditActions } from './hooks/useSelectionAndEditActions';
import { useSplitView } from './hooks/useSplitView';
import { useWorkspaceDocuments } from './hooks/useWorkspaceDocuments';
import type {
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

  const clearTransientOverlay = useCallback(() => {
    setHoverPoint(null);
    setSelection(null);
  }, []);

  const workspace = useWorkspaceDocuments(clearTransientOverlay);
  const { activeDocument, activeStack, activeLayer, compositedBuffer } = workspace;
  const zoom = ZOOM_STEPS[activeDocument.zoomIndex] ?? 1;

  const handleSelectDiscreteColor = useCallback(
    (color: HexColor) => {
      tools.setActiveColor(color);
      tools.recordRecentColor(color);
    },
    [tools],
  );

  const {
    favoriteColors,
    lastSavedSlot: lastSavedFavoriteSlot,
    isDefaultFavorites,
    selectFavorite: handleSelectFavorite,
    saveFavorite: handleSaveFavorite,
    resetFavorites: handleResetFavorites,
  } = useFavoriteColors(tools.activeColor, handleSelectDiscreteColor);

  const handleCommitLayerBuffer = useCallback(
    (documentId: string, nextBuffer: PixelBuffer) => {
      workspace.commitLayerBufferForDocument(documentId, nextBuffer);
      if (COLOR_PAINTING_TOOLS.has(tools.activeTool)) {
        tools.recordRecentColor(tools.activeColor);
      }
    },
    [workspace, tools],
  );

  const showNoticeRef = useRef<(kind: 'info' | 'error', text: string) => void>(
    () => undefined,
  );
  const showNoticeProxy = useCallback((kind: 'info' | 'error', text: string) => {
    showNoticeRef.current(kind, text);
  }, []);

  const activateSelectTool = useCallback(() => {
    tools.setActiveTool('select');
  }, [tools]);

  const edits = useSelectionAndEditActions({
    documents: workspace.documents,
    activeDocumentId: activeDocument.id,
    activeStack,
    activeLayer,
    selection,
    outlineColor: tools.outlineColor,
    outlineConnectivity: tools.outlineConnectivity,
    setSelection,
    commitActiveLayerBuffer: workspace.commitActiveLayerBuffer,
    activateSelectTool,
    showNotice: showNoticeProxy,
  });

  const splitView = useSplitView({
    activeDocumentId: activeDocument.id,
    onBeforeFocusChange: edits.flushSelectionIfPresent,
    onSelectWorkspaceDocument: workspace.selectDocument,
    onCloseWorkspaceDocument: workspace.closeDocument,
    onPrevWorkspaceDocument: workspace.prevDocument,
    onNextWorkspaceDocument: workspace.nextDocument,
  });

  const persistence = useProjectPersistence({
    documents: workspace.documents,
    activeDocumentId: activeDocument.id,
    activeDocumentName: activeDocument.name,
    splitLayout: splitView.splitLayout,
    restoreWorkspace: workspace.restoreWorkspace,
    restoreSplitLayout: splitView.restoreSplitLayout,
    onBeforeProjectLoad: edits.clearSelection,
    prepareDocumentsForSave: edits.prepareDocumentsForSave,
  });
  showNoticeRef.current = persistence.showNotice;

  // --- Tool & Workspace Transitions ---

  const handleSelectTool = useCallback(
    (nextTool: DrawingTool) => {
      if (nextTool !== 'select' && selection) {
        edits.commitActiveSelection(selection);
      }
      tools.setActiveTool(nextTool);
    },
    [selection, edits, tools],
  );

  const handleCreateDocument = useCallback(() => {
    edits.flushSelectionIfPresent();
    const createdId = workspace.createDocument();
    splitView.syncCreatedDocument(createdId);
  }, [edits, workspace, splitView]);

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
      edits.flushSelectionIfPresent();
      workspace.changeDimensions(dimensions, anchor);
    },
    [edits, workspace],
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
    edits.flushSelectionIfPresent();
    setIsExportOpen(true);
  }, [edits]);

  const handleOpenAdjustColor = useCallback(() => {
    if (!activeLayer.visible) {
      persistence.showNotice('error', 'Unhide the active layer before adjusting colors.');
      return;
    }
    if (selection && selection.floatingPixels !== null) {
      edits.commitActiveSelection(selection);
    }
    setIsAdjustColorOpen(true);
  }, [activeLayer.visible, selection, edits, persistence]);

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

  const handleSelectLayer = useCallback(
    (layerId: string) => {
      edits.flushSelectionIfPresent();
      workspace.selectActiveLayer(layerId);
    },
    [edits, workspace],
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
    onActivateSelectTool: activateSelectTool,
    onNotify: persistence.showNotice,
  });

  const handleTogglePreviewTiled = useCallback(() => {
    preferences.togglePreviewTiled(Math.max(activeStack.width, activeStack.height));
  }, [preferences, activeStack.width, activeStack.height]);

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
    onSelectTool: handleSelectTool,
    onSelectAll: edits.selectAll,
    onCopy: pixelClipboard.copySelection,
    onCut: pixelClipboard.cutSelection,
    onNudgeSelection: edits.nudgeSelection,
    onCommitSelection: () => edits.commitActiveSelection(selection),
    onCancelSelection: edits.clearSelection,
    onDeleteSelection: edits.deleteSelection,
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
        activeTool={tools.activeTool}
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
            toolOptions={tools.toolOptions}
            selection={selection}
            onFocusPane={splitView.focusPane}
            onAssignPaneDocument={splitView.assignPaneDocument}
            onCloseSplitPane={splitView.closeSplitPane}
            onDropTabToSplit={splitView.dropTabToSplit}
            onMoveSplitPane={splitView.moveSplitPane}
            onCommitLayerBuffer={handleCommitLayerBuffer}
            onChangeSelection={setSelection}
            onCommitSelection={edits.commitActiveSelection}
            onPickColor={tools.setActiveColor}
            onHoverPoint={setHoverPoint}
            onZoomDocumentIn={workspace.zoomDocumentIn}
            onZoomDocumentOut={workspace.zoomDocumentOut}
          />

          <StatusBar
            dimensions={{ width: activeStack.width, height: activeStack.height }}
            activeLayerName={activeLayer.name}
            isActiveLayerVisible={activeLayer.visible}
            isActiveLayerAlphaLocked={activeLayer.alphaLock}
            activeTool={tools.activeTool}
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
              scale={preferences.previewScale}
              isTiled={preferences.isPreviewTiled}
              canWrapLayer={activeLayer.visible}
              onChangeScale={preferences.setPreviewScale}
              onZoomIn={preferences.previewZoomIn}
              onZoomOut={preferences.previewZoomOut}
              onToggleTiled={handleTogglePreviewTiled}
              onWrapOffset={edits.wrapOffsetAction}
            />
            <SizeSelector
              dimensions={{ width: activeStack.width, height: activeStack.height }}
              onChangeDimensions={handleChangeDimensions}
            />
            <PalettePanel
              activeColor={tools.activeColor}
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
              onSelectColor={tools.setActiveColor}
              onSelectSecondaryColor={tools.setSecondaryColor}
              onSwapColors={tools.swapColors}
              onResetDefaultColors={tools.resetDefaultColors}
              onCommitRecentColor={tools.recordRecentColor}
              onSelectFavorite={handleSelectFavorite}
              onSaveFavorite={handleSaveFavorite}
              onResetFavorites={handleResetFavorites}
              onAddSwatch={addCustomSwatch}
              onReplaceColor={edits.replaceColorAction}
            />
            <LayersPanel
              stack={activeStack}
              onSelectLayer={handleSelectLayer}
              onAddLayer={() => {
                edits.flushSelectionIfPresent();
                workspace.addNewLayer();
              }}
              onDuplicateLayer={(id) => {
                edits.flushSelectionIfPresent();
                workspace.duplicateLayerById(id);
              }}
              onDeleteLayer={(id) => {
                setSelection(null);
                workspace.deleteLayerById(id);
              }}
              onRenameLayer={workspace.renameLayerById}
              onToggleVisibility={workspace.toggleLayerVisibility}
              onSoloLayer={workspace.soloLayerById}
              onToggleAlphaLock={workspace.toggleLayerAlphaLock}
              onPreviewOpacity={workspace.previewLayerOpacity}
              onCommitOpacity={workspace.commitLayerOpacity}
              onMoveLayer={(id, dir) => {
                edits.flushSelectionIfPresent();
                workspace.moveLayerById(id, dir);
              }}
              onReorderLayer={(src, target, pos) => {
                edits.flushSelectionIfPresent();
                workspace.reorderLayerById(src, target, pos);
              }}
              onMergeLayerDown={(id) => {
                edits.flushSelectionIfPresent();
                workspace.mergeLayerDownById(id);
              }}
              onFlattenLayers={() => {
                edits.flushSelectionIfPresent();
                workspace.flattenLayers();
                persistence.showNotice('info', 'Flattened visible layers');
              }}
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
