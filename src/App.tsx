import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { CanvasSplitStage } from './components/CanvasSplitStage';
import { DocumentTabBar } from './components/DocumentTabBar';
import { ExportModal } from './components/ExportModal';
import { HelpModal } from './components/HelpModal';
import { ImportModal } from './components/ImportModal';
import { LayersPanel } from './components/LayersPanel';
import { PalettePanel } from './components/PalettePanel';
import { SizeSelector } from './components/SizeSelector';
import { StatusBar } from './components/StatusBar';
import { Toolbar } from './components/Toolbar';
import { DEFAULT_SWATCHES, ZOOM_STEPS } from './constants/editor';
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
import { getNextSymmetryMode } from './engine/symmetry';
import { transformPixelBuffer, transformSelection } from './engine/transform';
import { useEditorShortcuts } from './hooks/useEditorShortcuts';
import { useFavoriteColors } from './hooks/useFavoriteColors';
import { usePixelClipboard } from './hooks/usePixelClipboard';
import { useSplitView } from './hooks/useSplitView';
import { useWorkspaceDocuments } from './hooks/useWorkspaceDocuments';
import {
  downloadProjectFile,
  loadAutoSaveProject,
  parseProjectJson,
  saveAutoSaveProject,
  serializeWorkspaceToProject,
} from './utils/projectStorage';
import type {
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
  ShapeFillMode,
  SymmetryMode,
  TransformAction,
} from './types';

export function App() {
  const [activeTool, setActiveTool] = useState<DrawingTool>('pencil');
  const [shapeFillMode, setShapeFillMode] = useState<ShapeFillMode>('outline');
  const [selectionShape, setSelectionShape] = useState<SelectionShape>('rectangle');
  const [symmetryMode, setSymmetryMode] = useState<SymmetryMode>('none');
  const [outlineColor, setOutlineColor] = useState<HexColor>('#000000');
  const [outlineConnectivity, setOutlineConnectivity] =
    useState<OutlineConnectivity>('4-way');
  const [selection, setSelection] = useState<PixelSelection | null>(null);
  const [activeColor, setActiveColor] = useState<HexColor>('#6366f1');
  const [customSwatches, setCustomSwatches] = useState<HexColor[]>([]);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [hoverPoint, setHoverPoint] = useState<GridPoint | null>(null);
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);
  const [hasHydratedAutoSave, setHasHydratedAutoSave] = useState<boolean>(false);
  const [autoSaveState, setAutoSaveState] = useState<
    'idle' | 'saving' | 'saved' | 'restored'
  >('idle');
  const [projectNotice, setProjectNotice] = useState<{
    kind: 'info' | 'error';
    text: string;
  } | null>(null);

  const projectFileInputRef = useRef<HTMLInputElement | null>(null);
  const skipInitialAutoSaveRef = useRef<boolean>(true);
  const noticeTimerRef = useRef<number | null>(null);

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

  const toolOptions = useMemo<CanvasToolOptions>(
    () => ({
      activeTool,
      shapeFillMode,
      selectionShape,
      symmetryMode,
      activeColor,
      showGrid,
    }),
    [activeTool, shapeFillMode, selectionShape, symmetryMode, activeColor, showGrid],
  );

  const showProjectNotice = useCallback(
    (kind: 'info' | 'error', text: string) => {
      setProjectNotice({ kind, text });
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      noticeTimerRef.current = window.setTimeout(() => {
        setProjectNotice(null);
        noticeTimerRef.current = null;
      }, kind === 'error' ? 5000 : 3000);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  // --- Selection & Auto Outline Actions ---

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

  const splitView = useSplitView({
    activeDocumentId: activeDocument.id,
    onBeforeFocusChange: flushSelectionIfPresent,
    onSelectWorkspaceDocument: workspace.selectDocument,
    onCloseWorkspaceDocument: workspace.closeDocument,
    onPrevWorkspaceDocument: workspace.prevDocument,
    onNextWorkspaceDocument: workspace.nextDocument,
  });

  // Restore auto-saved workspace from IndexedDB / localStorage on startup.
  const { restoreWorkspace } = workspace;
  const { restoreSplitLayout } = splitView;

  useEffect(() => {
    let cancelled = false;
    void loadAutoSaveProject().then((restored) => {
      if (cancelled) {
        return;
      }
      if (restored) {
        restoreWorkspace(restored.documents, restored.activeDocumentId);
        restoreSplitLayout(restored.splitLayout);
        setAutoSaveState('restored');
      }
      setHasHydratedAutoSave(true);
    });
    return () => {
      cancelled = true;
    };
  }, [restoreWorkspace, restoreSplitLayout]);

  // Debounced automatic persistence whenever workspace documents or split layout change.
  useEffect(() => {
    if (!hasHydratedAutoSave) {
      return;
    }
    if (skipInitialAutoSaveRef.current) {
      skipInitialAutoSaveRef.current = false;
      return;
    }

    setAutoSaveState('saving');
    const timer = window.setTimeout(() => {
      const project = serializeWorkspaceToProject(
        workspace.documents,
        activeDocument.id,
        splitView.splitLayout,
      );
      void saveAutoSaveProject(project).then(() => {
        setAutoSaveState('saved');
      });
    }, 600);

    return () => window.clearTimeout(timer);
  }, [hasHydratedAutoSave, workspace.documents, activeDocument.id, splitView.splitLayout]);

  const handleCycleSymmetryMode = useCallback(() => {
    setSymmetryMode((prev) => getNextSymmetryMode(prev));
  }, []);

  const handleSaveProject = useCallback(() => {
    flushSelectionIfPresent();
    const project = serializeWorkspaceToProject(
      workspace.documents,
      activeDocument.id,
      splitView.splitLayout,
    );
    void saveAutoSaveProject(project);
    downloadProjectFile(project, activeDocument.name);
    setAutoSaveState('saved');
    showProjectNotice('info', `Saved ${activeDocument.name}.pim.json`);
  }, [
    flushSelectionIfPresent,
    workspace.documents,
    activeDocument.id,
    activeDocument.name,
    splitView.splitLayout,
    showProjectNotice,
  ]);

  const handleOpenProject = useCallback(() => {
    projectFileInputRef.current?.click();
  }, []);

  const handleProjectFileSelected = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) {
        return;
      }

      try {
        const text = await file.text();
        const parsed = parseProjectJson(text);
        if (!parsed.ok) {
          showProjectNotice('error', parsed.error);
          return;
        }

        setSelection(null);
        restoreWorkspace(parsed.data.documents, parsed.data.activeDocumentId);
        restoreSplitLayout(parsed.data.splitLayout);
        const snapshot = serializeWorkspaceToProject(
          parsed.data.documents,
          parsed.data.activeDocumentId,
          parsed.data.splitLayout,
        );
        void saveAutoSaveProject(snapshot);
        setAutoSaveState('saved');
        showProjectNotice('info', `Loaded ${file.name}`);
      } catch {
        showProjectNotice('error', 'Could not read the selected project file.');
      }
    },
    [restoreWorkspace, restoreSplitLayout, showProjectNotice],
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

  const handleTransform = useCallback(
    (action: TransformAction) => {
      if (!activeLayer.visible) {
        showProjectNotice('error', 'Unhide the active layer before transforming.');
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
        showProjectNotice('info', `${actionLabels[action]} (selection)`);
        return;
      }

      const result = transformPixelBuffer(activeLayer.buffer, action);
      if (result.changed) {
        workspace.commitActiveLayerBuffer(result.buffer);
        showProjectNotice('info', `${actionLabels[action]} (layer)`);
      }
    },
    [activeLayer.visible, activeLayer.buffer, selection, workspace, showProjectNotice],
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
    setSelection(null);
    workspace.clearLayer();
  }, [workspace]);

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

  const handleSelectLayer = useCallback(
    (layerId: string) => {
      flushSelectionIfPresent();
      workspace.selectActiveLayer(layerId);
    },
    [flushSelectionIfPresent, workspace],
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

  const handleActivateSelectTool = useCallback(() => {
    setActiveTool('select');
  }, []);

  const pixelClipboard = usePixelClipboard({
    disabled: isImportOpen || isExportOpen || isHelpOpen,
    activeLayerBuffer: activeLayer.buffer,
    isActiveLayerVisible: activeLayer.visible,
    selection,
    onCommitActiveLayerBuffer: workspace.commitActiveLayerBuffer,
    onChangeSelection: setSelection,
    onActivateSelectTool: handleActivateSelectTool,
    onNotify: showProjectNotice,
  });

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
    onCopy: pixelClipboard.copySelection,
    onCut: pixelClipboard.cutSelection,
    onNudgeSelection: handleNudgeSelection,
    onCommitSelection: () => commitActiveSelection(selection),
    onCancelSelection: handleCancelSelection,
    onDeleteSelection: handleDeleteSelection,
    onApplyAutoOutline: handleApplyAutoOutline,
    onTransform: handleTransform,
    onCycleSymmetryMode: handleCycleSymmetryMode,
    onSaveProject: handleSaveProject,
    onSelectFavorite: handleSelectFavorite,
    onSaveFavorite: handleSaveFavorite,
    onPrevDocument: splitView.prevDocumentOrPane,
    onNextDocument: splitView.nextDocumentOrPane,
    onNewDocument: handleCreateDocument,
    onOpenHelp: () => setIsHelpOpen(true),
  });

  const hoveredColor = hoverPoint
    ? getPixel(compositedBuffer, hoverPoint.x, hoverPoint.y)
    : null;

  const saveStatusText = projectNotice
    ? projectNotice.text
    : autoSaveState === 'saving'
      ? 'Saving...'
      : autoSaveState === 'saved'
        ? 'Auto-saved'
        : autoSaveState === 'restored'
          ? 'Session restored'
          : null;
  const saveStatusIsError = projectNotice?.kind === 'error';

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
          symmetryMode={symmetryMode}
          outlineColor={outlineColor}
          outlineConnectivity={outlineConnectivity}
          canApplyAutoOutline={activeLayer.visible}
          canTransform={activeLayer.visible}
          hasSelection={selection !== null}
          canCopyCut={activeLayer.visible}
          canPaste={activeLayer.visible && pixelClipboard.hasClipboard}
          showGrid={showGrid}
          canUndo={canUndo(activeDocument.history)}
          canRedo={canRedo(activeDocument.history)}
          zoom={zoom}
          canZoomIn={activeDocument.zoomIndex < ZOOM_STEPS.length - 1}
          canZoomOut={activeDocument.zoomIndex > 0}
          onSelectTool={handleSelectTool}
          onChangeShapeFillMode={setShapeFillMode}
          onChangeSelectionShape={setSelectionShape}
          onCycleSymmetryMode={handleCycleSymmetryMode}
          onChangeOutlineColor={setOutlineColor}
          onApplyAutoOutline={handleApplyAutoOutline}
          onToggleOutlineConnectivity={handleToggleOutlineConnectivity}
          onTransform={handleTransform}
          onToggleGrid={() => setShowGrid((prev) => !prev)}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onCut={pixelClipboard.cutSelection}
          onCopy={pixelClipboard.copySelection}
          onPaste={pixelClipboard.pasteClipboard}
          onZoomIn={workspace.zoomIn}
          onZoomOut={workspace.zoomOut}
          onZoomReset={workspace.zoomReset}
          onClear={handleClearLayer}
          onOpenProject={handleOpenProject}
          onSaveProject={handleSaveProject}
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
            activeTool={activeTool}
            selectionShape={selectionShape}
            shapeFillMode={shapeFillMode}
            symmetryMode={symmetryMode}
            hoverPoint={hoverPoint}
            hoveredColor={hoveredColor}
            selection={selection}
            saveStatusText={saveStatusText}
            saveStatusIsError={saveStatusIsError}
          />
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

      <HelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />

      <input
        ref={projectFileInputRef}
        type="file"
        accept=".pim.json,.json,application/json"
        style={{ display: 'none' }}
        aria-hidden="true"
        onChange={handleProjectFileSelected}
      />
    </div>
  );
}

export default App;
