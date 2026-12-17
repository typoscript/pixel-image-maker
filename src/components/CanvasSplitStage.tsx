import { useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent, ReactNode } from 'react';
import { ZOOM_STEPS, computeBasePixelScale } from '../constants/editor';
import { MAX_SPLIT_PANES } from '../types';
import type {
  CanvasDocument,
  CanvasToolOptions,
  GridPoint,
  HexColor,
  PixelBuffer,
  PixelSelection,
  SplitDropZone,
  SplitLayout,
  SplitNode,
} from '../types';
import {
  countSplitPanes,
  findSplitPane,
  listSplitDocumentIds,
} from '../utils/splitLayout';
import { PixelCanvas } from './PixelCanvas';
import {
  SPLIT_ZONE_LABELS,
  SplitPaneView,
  detectSplitDropZone,
  isTabDragEvent,
  resolveDroppedDocumentId,
} from './SplitPaneView';
import type { SplitDragContext, StageHoverTarget } from './SplitPaneView';

export interface CanvasSplitStageProps {
  documents: readonly CanvasDocument[];
  activeDocument: CanvasDocument;
  activeCompositedBuffer: PixelBuffer;
  splitLayout: SplitLayout | null;
  draggingTabId: string | null;
  toolOptions: CanvasToolOptions;
  selection: PixelSelection | null;
  onFocusPane: (paneId: string) => void;
  onAssignPaneDocument: (paneId: string, documentId: string) => void;
  onCloseSplitPane: (paneId: string) => void;
  onDropTabToSplit: (
    documentId: string,
    targetPaneId: string | null,
    zone: SplitDropZone,
  ) => void;
  onMoveSplitPane: (
    sourcePaneId: string,
    targetPaneId: string,
    zone: SplitDropZone,
  ) => void;
  onCommitLayerBuffer: (documentId: string, nextBuffer: PixelBuffer) => void;
  onChangeSelection: (nextSelection: PixelSelection | null) => void;
  onCommitSelection: (selectionToCommit?: PixelSelection | null) => void;
  onPickColor: (color: HexColor) => void;
  onHoverPoint: (point: GridPoint | null) => void;
  onZoomDocumentIn: (documentId: string) => void;
  onZoomDocumentOut: (documentId: string) => void;
}

/**
 * Canvas stage supporting full-screen single view and multi-pane drag-to-split
 * layouts up to 8 panes (horizontal/vertical equal rows/columns, 2x2, 4x2, and custom nested splits).
 * Prevents duplicate tabs in split view and supports dragging pane headers to rearrange.
 */
export function CanvasSplitStage({
  documents,
  activeDocument,
  activeCompositedBuffer,
  splitLayout,
  draggingTabId,
  toolOptions,
  selection,
  onFocusPane,
  onAssignPaneDocument,
  onCloseSplitPane,
  onDropTabToSplit,
  onMoveSplitPane,
  onCommitLayerBuffer,
  onChangeSelection,
  onCommitSelection,
  onPickColor,
  onHoverPoint,
  onZoomDocumentIn,
  onZoomDocumentOut,
}: CanvasSplitStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  const [hoverTarget, setHoverTarget] = useState<StageHoverTarget | null>(null);
  const [draggingPaneId, setDraggingPaneId] = useState<string | null>(null);

  useEffect(() => {
    const element = stageRef.current;
    if (!element) {
      return;
    }

    const updateSize = (): void => {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const nextWidth = Math.round(rect.width);
      const nextHeight = Math.round(rect.height);
      setStageSize((prev) =>
        prev && prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight },
      );
    };

    updateSize();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }

    const observer = new ResizeObserver(updateSize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!draggingTabId && !draggingPaneId) {
      setHoverTarget(null);
    }
  }, [draggingTabId, draggingPaneId]);

  const draggingTabDoc = useMemo(
    () =>
      draggingTabId
        ? documents.find((doc) => doc.id === draggingTabId) ?? null
        : null,
    [documents, draggingTabId],
  );

  const draggingPaneDoc = useMemo(() => {
    if (!draggingPaneId || !splitLayout) {
      return null;
    }
    const pane = findSplitPane(splitLayout.root, draggingPaneId);
    if (!pane) {
      return null;
    }
    return documents.find((doc) => doc.id === pane.documentId) ?? null;
  }, [draggingPaneId, splitLayout, documents]);

  const openDocumentIds = useMemo(
    () =>
      splitLayout
        ? listSplitDocumentIds(splitLayout.root)
        : new Set<string>([activeDocument.id]),
    [splitLayout, activeDocument.id],
  );

  const paneCount = useMemo(
    () => (splitLayout ? countSplitPanes(splitLayout.root) : 1),
    [splitLayout],
  );
  const isAtMaxPanes = paneCount >= MAX_SPLIT_PANES;

  const dragContext: SplitDragContext = {
    openDocumentIds,
    isAtMaxPanes,
    draggingTabId,
    draggingTabName: draggingTabDoc?.name ?? null,
    draggingPaneId,
    draggingPaneName: draggingPaneDoc?.name ?? null,
    hoverTarget,
    onSetHoverTarget: setHoverTarget,
    onStartPaneDrag: setDraggingPaneId,
    onEndPaneDrag: () => {
      setDraggingPaneId(null);
      setHoverTarget(null);
    },
  };

  const handleStageDragOver = (event: DragEvent<HTMLDivElement>): void => {
    if (splitLayout !== null) {
      return;
    }
    if (!isTabDragEvent(event, draggingTabId)) {
      return;
    }

    event.preventDefault();

    if (draggingTabId === activeDocument.id) {
      event.dataTransfer.dropEffect = 'none';
      if (
        !hoverTarget ||
        hoverTarget.targetPaneId !== null ||
        hoverTarget.mode !== 'blocked'
      ) {
        setHoverTarget({ targetPaneId: null, mode: 'blocked' });
      }
      return;
    }

    event.dataTransfer.dropEffect = 'move';
    const rect = event.currentTarget.getBoundingClientRect();
    const zone = detectSplitDropZone(rect, event.clientX, event.clientY);
    if (
      !hoverTarget ||
      hoverTarget.targetPaneId !== null ||
      hoverTarget.mode !== 'split' ||
      hoverTarget.zone !== zone
    ) {
      setHoverTarget({ targetPaneId: null, mode: 'split', zone });
    }
  };

  const handleStageDragLeave = (event: DragEvent<HTMLDivElement>): void => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setHoverTarget(null);
    }
  };

  const handleStageDrop = (event: DragEvent<HTMLDivElement>): void => {
    if (splitLayout !== null) {
      setHoverTarget(null);
      return;
    }

    const sourceId = resolveDroppedDocumentId(event, draggingTabId, documents);
    if (!sourceId || sourceId === activeDocument.id) {
      setHoverTarget(null);
      return;
    }

    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const zone = detectSplitDropZone(rect, event.clientX, event.clientY);
    setHoverTarget(null);
    onDropTabToSplit(sourceId, null, zone);
  };

  const renderSplitNode = (node: SplitNode): ReactNode => {
    if (node.type === 'pane') {
      const paneDoc =
        documents.find((candidate) => candidate.id === node.documentId) ??
        activeDocument;

      return (
        <SplitPaneView
          key={node.id}
          pane={node}
          document={paneDoc}
          documents={documents}
          isActivePane={splitLayout?.activePaneId === node.id}
          toolOptions={toolOptions}
          selection={selection}
          dragContext={dragContext}
          onFocusPane={onFocusPane}
          onAssignDocument={onAssignPaneDocument}
          onClosePane={onCloseSplitPane}
          onDropTabOnPane={(docId, targetPaneId, zone) =>
            onDropTabToSplit(docId, targetPaneId, zone)
          }
          onDropPaneOnPane={onMoveSplitPane}
          onCommitLayerBuffer={onCommitLayerBuffer}
          onChangeSelection={onChangeSelection}
          onCommitSelection={onCommitSelection}
          onPickColor={onPickColor}
          onHoverPoint={onHoverPoint}
          onZoomIn={onZoomDocumentIn}
          onZoomOut={onZoomDocumentOut}
        />
      );
    }

    return (
      <div
        key={node.id}
        className={`split-group ${
          node.direction === 'horizontal' ? 'is-horizontal' : 'is-vertical'
        }`}
      >
        {node.children.map((child) => renderSplitNode(child))}
      </div>
    );
  };

  const singleStack = activeDocument.history.present;
  const singleZoom = ZOOM_STEPS[activeDocument.zoomIndex] ?? 1;
  const singleTargetStageSize = useMemo(() => {
    if (!stageSize) {
      return 512;
    }
    const available = Math.min(stageSize.width - 24, stageSize.height - 24);
    return Math.min(512, Math.max(128, available));
  }, [stageSize]);
  const singleBasePixelScale = useMemo(
    () =>
      computeBasePixelScale(
        singleStack.width,
        singleStack.height,
        singleTargetStageSize,
      ),
    [singleStack.width, singleStack.height, singleTargetStageSize],
  );
  const isCompactLayout = paneCount >= 5;

  return (
    <div
      ref={stageRef}
      className={`canvas-split-stage ${isCompactLayout ? 'is-compact' : ''}`}
      onDragOver={handleStageDragOver}
      onDragLeave={handleStageDragLeave}
      onDrop={handleStageDrop}
    >
      {splitLayout ? (
        renderSplitNode(splitLayout.root)
      ) : (
        <PixelCanvas
          layerStack={singleStack}
          compositedBuffer={activeCompositedBuffer}
          toolOptions={toolOptions}
          selection={selection}
          pixelScale={singleBasePixelScale}
          zoom={singleZoom}
          onCommitActiveLayerBuffer={(nextBuffer) =>
            onCommitLayerBuffer(activeDocument.id, nextBuffer)
          }
          onChangeSelection={onChangeSelection}
          onCommitSelection={onCommitSelection}
          onPickColor={onPickColor}
          onHoverPoint={onHoverPoint}
          onZoomIn={() => onZoomDocumentIn(activeDocument.id)}
          onZoomOut={() => onZoomDocumentOut(activeDocument.id)}
        />
      )}

      {!splitLayout && hoverTarget && hoverTarget.targetPaneId === null && (
        <div
          className={`split-drop-preview ${
            hoverTarget.mode === 'blocked' ? 'is-blocked' : `is-${hoverTarget.zone}`
          }`}
          aria-hidden="true"
        >
          <span className="split-drop-pill">
            {hoverTarget.mode === 'blocked'
              ? 'Already open on canvas · Drag a different tab to split'
              : `${SPLIT_ZONE_LABELS[hoverTarget.zone]}${
                  draggingTabDoc ? ` · ${draggingTabDoc.name}` : ''
                }`}
          </span>
        </div>
      )}
    </div>
  );
}
