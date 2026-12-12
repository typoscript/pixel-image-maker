import { useEffect, useMemo, useState } from 'react';
import type { DragEvent, ReactNode } from 'react';
import { ZOOM_STEPS, computeBasePixelScale } from '../constants/editor';
import { compositeLayers } from '../engine/layers';
import { MAX_SPLIT_PANES } from '../types';
import type {
  CanvasDocument,
  DrawingTool,
  GridPoint,
  HexColor,
  PixelBuffer,
  PixelSelection,
  SelectionShape,
  ShapeFillMode,
  SplitDropZone,
  SplitLayout,
  SplitNode,
  SplitPaneLeaf,
} from '../types';
import {
  countSplitPanes,
  findSplitPane,
  listSplitDocumentIds,
} from '../utils/splitLayout';
import { TAB_DRAG_MIME } from './DocumentTabBar';
import { PixelCanvas } from './PixelCanvas';

export const PANE_DRAG_MIME = 'application/x-pixel-image-maker-pane';

export interface CanvasSplitStageProps {
  documents: readonly CanvasDocument[];
  activeDocument: CanvasDocument;
  activeCompositedBuffer: PixelBuffer;
  splitLayout: SplitLayout | null;
  draggingTabId: string | null;
  activeTool: DrawingTool;
  shapeFillMode: ShapeFillMode;
  selectionShape: SelectionShape;
  selection: PixelSelection | null;
  activeColor: HexColor;
  showGrid: boolean;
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

type StageHoverTarget =
  | { targetPaneId: null; mode: 'split'; zone: SplitDropZone }
  | { targetPaneId: null; mode: 'blocked' }
  | { targetPaneId: string; mode: 'split'; zone: SplitDropZone }
  | { targetPaneId: string; mode: 'move'; zone: SplitDropZone }
  | { targetPaneId: string; mode: 'replace' }
  | { targetPaneId: string; mode: 'blocked' };

const SPLIT_ZONE_LABELS: Record<SplitDropZone, string> = {
  left: 'Split Left',
  right: 'Split Right',
  top: 'Split Top',
  bottom: 'Split Bottom',
};

const MOVE_ZONE_LABELS: Record<SplitDropZone, string> = {
  left: 'Move Left',
  right: 'Move Right',
  top: 'Move Top',
  bottom: 'Move Bottom',
};

function detectSplitDropZone(
  rect: DOMRect,
  clientX: number,
  clientY: number,
): SplitDropZone {
  const nx = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
  const ny = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));

  const candidates: readonly { zone: SplitDropZone; dist: number }[] = [
    { zone: 'left', dist: nx },
    { zone: 'right', dist: 1 - nx },
    { zone: 'top', dist: ny },
    { zone: 'bottom', dist: 1 - ny },
  ];

  let closest = candidates[0]!;
  for (let i = 1; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    if (candidate && candidate.dist < closest.dist) {
      closest = candidate;
    }
  }
  return closest.zone;
}

function isTabDragEvent(
  event: DragEvent<HTMLDivElement>,
  draggingTabId: string | null,
): boolean {
  return (
    draggingTabId !== null ||
    Array.from(event.dataTransfer.types).includes(TAB_DRAG_MIME)
  );
}

function isPaneDragEvent(
  event: DragEvent<HTMLDivElement>,
  draggingPaneId: string | null,
): boolean {
  return (
    draggingPaneId !== null ||
    Array.from(event.dataTransfer.types).includes(PANE_DRAG_MIME)
  );
}

function resolveDroppedDocumentId(
  event: DragEvent<HTMLDivElement>,
  draggingTabId: string | null,
  documents: readonly CanvasDocument[],
): string | null {
  const sourceId =
    draggingTabId ||
    event.dataTransfer.getData(TAB_DRAG_MIME) ||
    event.dataTransfer.getData('text/plain');

  if (!sourceId || !documents.some((doc) => doc.id === sourceId)) {
    return null;
  }
  return sourceId;
}

interface SplitPaneViewProps {
  pane: SplitPaneLeaf;
  document: CanvasDocument;
  documents: readonly CanvasDocument[];
  openDocumentIds: ReadonlySet<string>;
  isActivePane: boolean;
  isAtMaxPanes: boolean;
  draggingTabId: string | null;
  draggingTabName: string | null;
  draggingPaneId: string | null;
  draggingPaneName: string | null;
  hoverTarget: StageHoverTarget | null;
  activeTool: DrawingTool;
  shapeFillMode: ShapeFillMode;
  selectionShape: SelectionShape;
  selection: PixelSelection | null;
  activeColor: HexColor;
  showGrid: boolean;
  onSetHoverTarget: (next: StageHoverTarget | null) => void;
  onStartPaneDrag: (paneId: string) => void;
  onEndPaneDrag: () => void;
  onFocusPane: (paneId: string) => void;
  onAssignDocument: (paneId: string, documentId: string) => void;
  onClosePane: (paneId: string) => void;
  onDropTabOnPane: (
    documentId: string,
    targetPaneId: string,
    zone: SplitDropZone,
  ) => void;
  onDropPaneOnPane: (
    sourcePaneId: string,
    targetPaneId: string,
    zone: SplitDropZone,
  ) => void;
  onCommitLayerBuffer: (documentId: string, nextBuffer: PixelBuffer) => void;
  onChangeSelection: (nextSelection: PixelSelection | null) => void;
  onCommitSelection: (selectionToCommit?: PixelSelection | null) => void;
  onPickColor: (color: HexColor) => void;
  onHoverPoint: (point: GridPoint | null) => void;
  onZoomIn: (documentId: string) => void;
  onZoomOut: (documentId: string) => void;
}

function SplitPaneView({
  pane,
  document: doc,
  documents,
  openDocumentIds,
  isActivePane,
  isAtMaxPanes,
  draggingTabId,
  draggingTabName,
  draggingPaneId,
  draggingPaneName,
  hoverTarget,
  activeTool,
  shapeFillMode,
  selectionShape,
  selection,
  activeColor,
  showGrid,
  onSetHoverTarget,
  onStartPaneDrag,
  onEndPaneDrag,
  onFocusPane,
  onAssignDocument,
  onClosePane,
  onDropTabOnPane,
  onDropPaneOnPane,
  onCommitLayerBuffer,
  onChangeSelection,
  onCommitSelection,
  onPickColor,
  onHoverPoint,
  onZoomIn,
  onZoomOut,
}: SplitPaneViewProps) {
  const stack = doc.history.present;
  const compositedBuffer = useMemo(() => compositeLayers(stack), [stack]);
  const zoom = ZOOM_STEPS[doc.zoomIndex] ?? 1;
  const basePixelScale = useMemo(
    () => computeBasePixelScale(stack.width, stack.height),
    [stack.width, stack.height],
  );

  const isBeingDragged = draggingPaneId === pane.id;
  const paneHover =
    hoverTarget && hoverTarget.targetPaneId === pane.id ? hoverTarget : null;

  const handleHeaderDragStart = (event: DragEvent<HTMLDivElement>): void => {
    if (
      event.target instanceof HTMLElement &&
      event.target.closest('select, button, input')
    ) {
      event.preventDefault();
      return;
    }

    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(PANE_DRAG_MIME, pane.id);
    onStartPaneDrag(pane.id);
  };

  const handleHeaderDragEnd = (): void => {
    onEndPaneDrag();
  };

  const handlePaneDragOver = (event: DragEvent<HTMLDivElement>): void => {
    // 1. Rearranging an existing split pane by dragging its header
    if (isPaneDragEvent(event, draggingPaneId)) {
      if (draggingPaneId === pane.id) {
        if (paneHover) {
          onSetHoverTarget(null);
        }
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = 'move';

      const rect = event.currentTarget.getBoundingClientRect();
      const zone = detectSplitDropZone(rect, event.clientX, event.clientY);
      if (paneHover?.mode !== 'move' || paneHover.zone !== zone) {
        onSetHoverTarget({ targetPaneId: pane.id, mode: 'move', zone });
      }
      return;
    }

    // 2. Dragging a document tab from the top tab bar
    if (!isTabDragEvent(event, draggingTabId)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const isDuplicate = draggingTabId !== null && openDocumentIds.has(draggingTabId);
    if (isDuplicate) {
      event.dataTransfer.dropEffect = 'none';
      if (paneHover?.mode !== 'blocked') {
        onSetHoverTarget({ targetPaneId: pane.id, mode: 'blocked' });
      }
      return;
    }

    event.dataTransfer.dropEffect = 'move';

    if (isAtMaxPanes) {
      if (paneHover?.mode !== 'replace') {
        onSetHoverTarget({ targetPaneId: pane.id, mode: 'replace' });
      }
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const zone = detectSplitDropZone(rect, event.clientX, event.clientY);
    if (paneHover?.mode !== 'split' || paneHover.zone !== zone) {
      onSetHoverTarget({ targetPaneId: pane.id, mode: 'split', zone });
    }
  };

  const handlePaneDrop = (event: DragEvent<HTMLDivElement>): void => {
    // 1. Drop from another split pane's header
    const sourcePaneId =
      draggingPaneId || event.dataTransfer.getData(PANE_DRAG_MIME);
    if (sourcePaneId) {
      event.preventDefault();
      event.stopPropagation();
      onSetHoverTarget(null);
      if (sourcePaneId !== pane.id) {
        const rect = event.currentTarget.getBoundingClientRect();
        const zone = detectSplitDropZone(rect, event.clientX, event.clientY);
        onDropPaneOnPane(sourcePaneId, pane.id, zone);
      }
      onEndPaneDrag();
      return;
    }

    // 2. Drop from the top document tab bar
    const sourceDocId = resolveDroppedDocumentId(event, draggingTabId, documents);
    if (!sourceDocId) {
      onSetHoverTarget(null);
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    onSetHoverTarget(null);

    if (openDocumentIds.has(sourceDocId)) {
      return;
    }

    if (isAtMaxPanes) {
      onAssignDocument(pane.id, sourceDocId);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const zone = detectSplitDropZone(rect, event.clientX, event.clientY);
    onDropTabOnPane(sourceDocId, pane.id, zone);
  };

  let previewClassName = '';
  let previewLabel = '';
  if (paneHover) {
    if (paneHover.mode === 'blocked') {
      previewClassName = 'split-drop-preview is-blocked';
      previewLabel = 'Already in Split View · Drag pane header to move';
    } else if (paneHover.mode === 'replace') {
      previewClassName = 'split-drop-preview is-replace';
      previewLabel = `Replace Pane${draggingTabName ? ` · ${draggingTabName}` : ''} (Max ${MAX_SPLIT_PANES})`;
    } else if (paneHover.mode === 'move') {
      previewClassName = `split-drop-preview is-move is-${paneHover.zone}`;
      previewLabel = `${MOVE_ZONE_LABELS[paneHover.zone]}${draggingPaneName ? ` · ${draggingPaneName}` : ''}`;
    } else {
      previewClassName = `split-drop-preview is-${paneHover.zone}`;
      previewLabel = `${SPLIT_ZONE_LABELS[paneHover.zone]}${draggingTabName ? ` · ${draggingTabName}` : ''}`;
    }
  }

  return (
    <div
      className={`split-pane ${isActivePane ? 'is-active' : ''} ${
        isBeingDragged ? 'is-dragging' : ''
      }`}
      onPointerDownCapture={() => {
        if (!isActivePane) {
          onFocusPane(pane.id);
        }
      }}
      onDragOver={handlePaneDragOver}
      onDrop={handlePaneDrop}
    >
      <div
        className="split-pane-header"
        draggable
        title="Drag this pane header onto another pane's edge to reposition it"
        onDragStart={handleHeaderDragStart}
        onDragEnd={handleHeaderDragEnd}
      >
        <div className="split-pane-title-group">
          <span className="split-pane-grip" aria-hidden="true">
            <svg width="10" height="12" viewBox="0 0 10 12" fill="currentColor">
              <circle cx="3" cy="2.5" r="1.1" />
              <circle cx="7" cy="2.5" r="1.1" />
              <circle cx="3" cy="6" r="1.1" />
              <circle cx="7" cy="6" r="1.1" />
              <circle cx="3" cy="9.5" r="1.1" />
              <circle cx="7" cy="9.5" r="1.1" />
            </svg>
          </span>
          <span
            className={`split-pane-dot ${isActivePane ? 'is-active' : ''}`}
            aria-hidden="true"
          />
          <select
            className="split-pane-select"
            value={doc.id}
            aria-label={`Select canvas for ${doc.name}`}
            onChange={(event) => onAssignDocument(pane.id, event.target.value)}
          >
            {documents.map((candidate) => {
              const isUsedElsewhere =
                candidate.id !== doc.id && openDocumentIds.has(candidate.id);
              return (
                <option
                  key={candidate.id}
                  value={candidate.id}
                  disabled={isUsedElsewhere}
                >
                  {isUsedElsewhere ? `${candidate.name} (Open)` : candidate.name}
                </option>
              );
            })}
          </select>
          <span className="document-tab-size">
            {stack.width}x{stack.height}
          </span>
        </div>

        <button
          type="button"
          className="split-pane-close"
          aria-label="Close Split Pane"
          title="Close this split pane"
          onClick={(event) => {
            event.stopPropagation();
            onClosePane(pane.id);
          }}
        >
          x
        </button>
      </div>

      <PixelCanvas
        layerStack={stack}
        compositedBuffer={compositedBuffer}
        activeTool={activeTool}
        shapeFillMode={shapeFillMode}
        selectionShape={selectionShape}
        selection={isActivePane ? selection : null}
        activeColor={activeColor}
        showGrid={showGrid}
        pixelScale={basePixelScale}
        zoom={zoom}
        onCommitActiveLayerBuffer={(nextBuffer) =>
          onCommitLayerBuffer(doc.id, nextBuffer)
        }
        onChangeSelection={onChangeSelection}
        onCommitSelection={onCommitSelection}
        onPickColor={onPickColor}
        onHoverPoint={isActivePane ? onHoverPoint : undefined}
        onZoomIn={() => onZoomIn(doc.id)}
        onZoomOut={() => onZoomOut(doc.id)}
      />

      {paneHover && (
        <div className={previewClassName} aria-hidden="true">
          <span className="split-drop-pill">{previewLabel}</span>
        </div>
      )}
    </div>
  );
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
  activeTool,
  shapeFillMode,
  selectionShape,
  selection,
  activeColor,
  showGrid,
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
  const [hoverTarget, setHoverTarget] = useState<StageHoverTarget | null>(null);
  const [draggingPaneId, setDraggingPaneId] = useState<string | null>(null);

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
      if (!hoverTarget || hoverTarget.targetPaneId !== null || hoverTarget.mode !== 'blocked') {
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
          openDocumentIds={openDocumentIds}
          isActivePane={splitLayout?.activePaneId === node.id}
          isAtMaxPanes={isAtMaxPanes}
          draggingTabId={draggingTabId}
          draggingTabName={draggingTabDoc?.name ?? null}
          draggingPaneId={draggingPaneId}
          draggingPaneName={draggingPaneDoc?.name ?? null}
          hoverTarget={hoverTarget}
          activeTool={activeTool}
          shapeFillMode={shapeFillMode}
          selectionShape={selectionShape}
          selection={selection}
          activeColor={activeColor}
          showGrid={showGrid}
          onSetHoverTarget={setHoverTarget}
          onStartPaneDrag={setDraggingPaneId}
          onEndPaneDrag={() => {
            setDraggingPaneId(null);
            setHoverTarget(null);
          }}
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
  const singleBasePixelScale = useMemo(
    () => computeBasePixelScale(singleStack.width, singleStack.height),
    [singleStack.width, singleStack.height],
  );

  const isCompactLayout = paneCount >= 5;

  return (
    <div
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
          activeTool={activeTool}
          shapeFillMode={shapeFillMode}
          selectionShape={selectionShape}
          selection={selection}
          activeColor={activeColor}
          showGrid={showGrid}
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
