import { useEffect, useMemo, useState } from 'react';
import type { DragEvent } from 'react';
import { ZOOM_STEPS, computeBasePixelScale } from '../constants/editor';
import { compositeLayers } from '../engine/layers';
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
} from '../types';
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
  onFocusPane: (paneIndex: 0 | 1) => void;
  onAssignPaneDocument: (paneIndex: 0 | 1, documentId: string) => void;
  onCloseSplitPane: (paneIndex: 0 | 1) => void;
  onDropTabToSplit: (documentId: string, zone: SplitDropZone) => void;
  onCommitLayerBuffer: (documentId: string, nextBuffer: PixelBuffer) => void;
  onChangeSelection: (nextSelection: PixelSelection | null) => void;
  onCommitSelection: (selectionToCommit?: PixelSelection | null) => void;
  onPickColor: (color: HexColor) => void;
  onHoverPoint: (point: GridPoint | null) => void;
  onZoomDocumentIn: (documentId: string) => void;
  onZoomDocumentOut: (documentId: string) => void;
}

const ZONE_LABELS: Record<SplitDropZone, string> = {
  left: 'Split Left',
  right: 'Split Right',
  top: 'Split Top',
  bottom: 'Split Bottom',
};

function detectSplitDropZone(rect: DOMRect, clientX: number, clientY: number): SplitDropZone {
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

interface SplitPaneViewProps {
  paneIndex: 0 | 1;
  document: CanvasDocument;
  documents: readonly CanvasDocument[];
  isActivePane: boolean;
  activeTool: DrawingTool;
  shapeFillMode: ShapeFillMode;
  selectionShape: SelectionShape;
  selection: PixelSelection | null;
  activeColor: HexColor;
  showGrid: boolean;
  onFocusPane: (paneIndex: 0 | 1) => void;
  onAssignDocument: (paneIndex: 0 | 1, documentId: string) => void;
  onClosePane: (paneIndex: 0 | 1) => void;
  onCommitLayerBuffer: (documentId: string, nextBuffer: PixelBuffer) => void;
  onChangeSelection: (nextSelection: PixelSelection | null) => void;
  onCommitSelection: (selectionToCommit?: PixelSelection | null) => void;
  onPickColor: (color: HexColor) => void;
  onHoverPoint: (point: GridPoint | null) => void;
  onZoomIn: (documentId: string) => void;
  onZoomOut: (documentId: string) => void;
}

function SplitPaneView({
  paneIndex,
  document: doc,
  documents,
  isActivePane,
  activeTool,
  shapeFillMode,
  selectionShape,
  selection,
  activeColor,
  showGrid,
  onFocusPane,
  onAssignDocument,
  onClosePane,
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

  return (
    <div
      className={`split-pane ${isActivePane ? 'is-active' : ''}`}
      onPointerDownCapture={() => {
        if (!isActivePane) {
          onFocusPane(paneIndex);
        }
      }}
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
            aria-label={`Select canvas for pane ${paneIndex + 1}`}
            onChange={(event) => onAssignDocument(paneIndex, event.target.value)}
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
          aria-label="Close Split View"
          title="Close this pane and return to single view"
          onClick={(event) => {
            event.stopPropagation();
            onClosePane(paneIndex);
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
    </div>
  );
}

/**
 * Canvas stage supporting both full-screen single view and Windows 11-style
 * drag-to-split 1:1 dual-pane view (top / bottom / left / right drop preview).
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
  const [hoverZone, setHoverZone] = useState<SplitDropZone | null>(null);

  useEffect(() => {
    if (!draggingTabId) {
      setHoverZone(null);
    }
  }, [draggingTabId]);

  const draggingDoc = useMemo(
    () => (draggingTabId ? documents.find((doc) => doc.id === draggingTabId) ?? null : null),
    [documents, draggingTabId],
  );

  const handleDragOver = (event: DragEvent<HTMLDivElement>): void => {
    const isTabDrag =
      draggingTabId !== null ||
      Array.from(event.dataTransfer.types).includes(TAB_DRAG_MIME);
    if (!isTabDrag) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';

    const rect = event.currentTarget.getBoundingClientRect();
    const zone = detectSplitDropZone(rect, event.clientX, event.clientY);
    if (hoverZone !== zone) {
      setHoverZone(zone);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>): void => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setHoverZone(null);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    const sourceId =
      draggingTabId ||
      event.dataTransfer.getData(TAB_DRAG_MIME) ||
      event.dataTransfer.getData('text/plain');

    if (!sourceId || !documents.some((doc) => doc.id === sourceId)) {
      setHoverZone(null);
      return;
    }

    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const zone = detectSplitDropZone(rect, event.clientX, event.clientY);
    setHoverZone(null);
    onDropTabToSplit(sourceId, zone);
  };

  const singleStack = activeDocument.history.present;
  const singleZoom = ZOOM_STEPS[activeDocument.zoomIndex] ?? 1;
  const singleBasePixelScale = useMemo(
    () => computeBasePixelScale(singleStack.width, singleStack.height),
    [singleStack.width, singleStack.height],
  );

  const firstPaneDoc = splitLayout
    ? documents.find((doc) => doc.id === splitLayout.firstDocumentId) ?? activeDocument
    : null;
  const secondPaneDoc = splitLayout
    ? documents.find((doc) => doc.id === splitLayout.secondDocumentId) ?? activeDocument
    : null;

  return (
    <div
      className="canvas-split-stage"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {splitLayout && firstPaneDoc && secondPaneDoc ? (
        <div
          className={`split-grid ${
            splitLayout.direction === 'horizontal' ? 'is-horizontal' : 'is-vertical'
          }`}
        >
          <SplitPaneView
            paneIndex={0}
            document={firstPaneDoc}
            documents={documents}
            isActivePane={splitLayout.activePaneIndex === 0}
            activeTool={activeTool}
            shapeFillMode={shapeFillMode}
            selectionShape={selectionShape}
            selection={selection}
            activeColor={activeColor}
            showGrid={showGrid}
            onFocusPane={onFocusPane}
            onAssignDocument={onAssignPaneDocument}
            onClosePane={onCloseSplitPane}
            onCommitLayerBuffer={onCommitLayerBuffer}
            onChangeSelection={onChangeSelection}
            onCommitSelection={onCommitSelection}
            onPickColor={onPickColor}
            onHoverPoint={onHoverPoint}
            onZoomIn={onZoomDocumentIn}
            onZoomOut={onZoomDocumentOut}
          />
          <SplitPaneView
            paneIndex={1}
            document={secondPaneDoc}
            documents={documents}
            isActivePane={splitLayout.activePaneIndex === 1}
            activeTool={activeTool}
            shapeFillMode={shapeFillMode}
            selectionShape={selectionShape}
            selection={selection}
            activeColor={activeColor}
            showGrid={showGrid}
            onFocusPane={onFocusPane}
            onAssignDocument={onAssignPaneDocument}
            onClosePane={onCloseSplitPane}
            onCommitLayerBuffer={onCommitLayerBuffer}
            onChangeSelection={onChangeSelection}
            onCommitSelection={onCommitSelection}
            onPickColor={onPickColor}
            onHoverPoint={onHoverPoint}
            onZoomIn={onZoomDocumentIn}
            onZoomOut={onZoomDocumentOut}
          />
        </div>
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

      {hoverZone && (
        <div
          className={`split-drop-preview is-${hoverZone}`}
          aria-hidden="true"
        >
          <span className="split-drop-pill">
            {ZONE_LABELS[hoverZone]}
            {draggingDoc ? ` · ${draggingDoc.name}` : ''}
          </span>
        </div>
      )}
    </div>
  );
}
