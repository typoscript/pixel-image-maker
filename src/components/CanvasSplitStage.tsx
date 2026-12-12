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
import { countSplitPanes } from '../utils/splitLayout';
import { TAB_DRAG_MIME } from './DocumentTabBar';
import { PixelCanvas } from './PixelCanvas';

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
  | { targetPaneId: string; mode: 'split'; zone: SplitDropZone }
  | { targetPaneId: string; mode: 'replace' };

const ZONE_LABELS: Record<SplitDropZone, string> = {
  left: 'Split Left',
  right: 'Split Right',
  top: 'Split Top',
  bottom: 'Split Bottom',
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
  isActivePane: boolean;
  isAtMaxPanes: boolean;
  draggingTabId: string | null;
  draggingDocName: string | null;
  hoverTarget: StageHoverTarget | null;
  activeTool: DrawingTool;
  shapeFillMode: ShapeFillMode;
  selectionShape: SelectionShape;
  selection: PixelSelection | null;
  activeColor: HexColor;
  showGrid: boolean;
  onSetHoverTarget: (next: StageHoverTarget | null) => void;
  onFocusPane: (paneId: string) => void;
  onAssignDocument: (paneId: string, documentId: string) => void;
  onClosePane: (paneId: string) => void;
  onDropTabOnPane: (
    documentId: string,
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
  isActivePane,
  isAtMaxPanes,
  draggingTabId,
  draggingDocName,
  hoverTarget,
  activeTool,
  shapeFillMode,
  selectionShape,
  selection,
  activeColor,
  showGrid,
  onSetHoverTarget,
  onFocusPane,
  onAssignDocument,
  onClosePane,
  onDropTabOnPane,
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

  const paneHover =
    hoverTarget && hoverTarget.targetPaneId === pane.id ? hoverTarget : null;

  const handlePaneDragOver = (event: DragEvent<HTMLDivElement>): void => {
    if (!isTabDragEvent(event, draggingTabId)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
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
    const sourceId = resolveDroppedDocumentId(event, draggingTabId, documents);
    if (!sourceId) {
      onSetHoverTarget(null);
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    onSetHoverTarget(null);

    if (isAtMaxPanes) {
      onAssignDocument(pane.id, sourceId);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const zone = detectSplitDropZone(rect, event.clientX, event.clientY);
    onDropTabOnPane(sourceId, pane.id, zone);
  };

  return (
    <div
      className={`split-pane ${isActivePane ? 'is-active' : ''}`}
      onPointerDownCapture={() => {
        if (!isActivePane) {
          onFocusPane(pane.id);
        }
      }}
      onDragOver={handlePaneDragOver}
      onDrop={handlePaneDrop}
    >
      <div className="split-pane-header">
        <div className="split-pane-title-group">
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
            {documents.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name}
              </option>
            ))}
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
        <div
          className={`split-drop-preview ${
            paneHover.mode === 'replace' ? 'is-replace' : `is-${paneHover.zone}`
          }`}
          aria-hidden="true"
        >
          <span className="split-drop-pill">
            {paneHover.mode === 'replace'
              ? `Replace Pane${draggingDocName ? ` · ${draggingDocName}` : ''} (Max ${MAX_SPLIT_PANES})`
              : `${ZONE_LABELS[paneHover.zone]}${draggingDocName ? ` · ${draggingDocName}` : ''}`}
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Canvas stage supporting full-screen single view and multi-pane drag-to-split
 * layouts up to 4 panes (1:1, 1:1:1, 1:1:1:1 horizontal/vertical, 2x2, and 1+2).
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
  onCommitLayerBuffer,
  onChangeSelection,
  onCommitSelection,
  onPickColor,
  onHoverPoint,
  onZoomDocumentIn,
  onZoomDocumentOut,
}: CanvasSplitStageProps) {
  const [hoverTarget, setHoverTarget] = useState<StageHoverTarget | null>(null);

  useEffect(() => {
    if (!draggingTabId) {
      setHoverTarget(null);
    }
  }, [draggingTabId]);

  const draggingDoc = useMemo(
    () => (draggingTabId ? documents.find((doc) => doc.id === draggingTabId) ?? null : null),
    [documents, draggingTabId],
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
    if (!sourceId) {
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
          isAtMaxPanes={isAtMaxPanes}
          draggingTabId={draggingTabId}
          draggingDocName={draggingDoc?.name ?? null}
          hoverTarget={hoverTarget}
          activeTool={activeTool}
          shapeFillMode={shapeFillMode}
          selectionShape={selectionShape}
          selection={selection}
          activeColor={activeColor}
          showGrid={showGrid}
          onSetHoverTarget={setHoverTarget}
          onFocusPane={onFocusPane}
          onAssignDocument={onAssignPaneDocument}
          onClosePane={onCloseSplitPane}
          onDropTabOnPane={(docId, targetPaneId, zone) =>
            onDropTabToSplit(docId, targetPaneId, zone)
          }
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

  return (
    <div
      className="canvas-split-stage"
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
          className={`split-drop-preview is-${hoverTarget.zone}`}
          aria-hidden="true"
        >
          <span className="split-drop-pill">
            {ZONE_LABELS[hoverTarget.zone]}
            {draggingDoc ? ` · ${draggingDoc.name}` : ''}
          </span>
        </div>
      )}
    </div>
  );
}
