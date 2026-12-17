import { memo, useEffect, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { renderPixelBufferToCanvas } from '../engine/canvasRenderer';
import { getActiveLayer, getActiveLayerIndex } from '../engine/layers';
import type { Layer, LayerBlendMode, LayerStack, PixelBuffer } from '../types';
import { InlineEditableText } from './InlineEditableText';

export interface LayersPanelProps {
  stack: LayerStack;
  onSelectLayer: (layerId: string) => void;
  onAddLayer: () => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onRenameLayer: (layerId: string, nextName: string) => void;
  onToggleVisibility: (layerId: string, visible: boolean) => void;
  onSoloLayer: (layerId: string) => void;
  onToggleAlphaLock: (layerId: string, alphaLock: boolean) => void;
  onChangeBlendMode: (layerId: string, blendMode: LayerBlendMode) => void;
  onPreviewOpacity: (layerId: string, opacity: number) => void;
  onCommitOpacity: () => void;
  onMoveLayer: (layerId: string, direction: 'up' | 'down') => void;
  onReorderLayer: (
    sourceLayerId: string,
    targetLayerId: string,
    position: 'above' | 'below',
  ) => void;
  onMergeLayerDown: (layerId: string) => void;
  onFlattenLayers: () => void;
}

interface BlendModeOption {
  value: LayerBlendMode;
  label: string;
  badge: string;
  title: string;
}

const BLEND_MODE_OPTIONS: readonly BlendModeOption[] = [
  {
    value: 'normal',
    label: 'Normal',
    badge: 'NOR',
    title: 'Normal - Standard alpha compositing',
  },
  {
    value: 'multiply',
    label: 'Multiply',
    badge: 'MUL',
    title: 'Multiply - Darkens colors for crisp pixel shadows',
  },
  {
    value: 'screen',
    label: 'Screen',
    badge: 'SCR',
    title: 'Screen - Softly brightens highlights and reflections',
  },
  {
    value: 'overlay',
    label: 'Overlay',
    badge: 'OVL',
    title: 'Overlay - Boosts contrast and color vibrancy',
  },
  {
    value: 'add',
    label: 'Add (Glow)',
    badge: 'ADD',
    title: 'Add (Linear Dodge) - Additive lighting for glow and magic effects',
  },
];

const BLEND_MODE_META: Record<LayerBlendMode, BlendModeOption> = {
  normal: BLEND_MODE_OPTIONS[0]!,
  multiply: BLEND_MODE_OPTIONS[1]!,
  screen: BLEND_MODE_OPTIONS[2]!,
  overlay: BLEND_MODE_OPTIONS[3]!,
  add: BLEND_MODE_OPTIONS[4]!,
};

interface LayerDropTarget {
  layerId: string;
  position: 'above' | 'below';
}

const LAYER_DRAG_MIME = 'application/x-pim-layer-id';

interface LayerThumbnailProps {
  buffer: PixelBuffer;
}

const LayerThumbnail = memo(function LayerThumbnail({ buffer }: LayerThumbnailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    renderPixelBufferToCanvas(ctx, buffer, {
      pixelScale: 1,
      showGrid: false,
    });
  }, [buffer]);

  return (
    <span className="layer-thumb-box" aria-hidden="true">
      <canvas ref={canvasRef} className="layer-thumb-canvas" />
    </span>
  );
});

/**
 * Photoshop-style Layers inspector panel placed below the Color Palette.
 * Supports drag-and-drop reordering, live thumbnails, visibility toggles,
 * Alt+Click Solo visibility, per-layer Alpha Lock, blend modes
 * (`normal`, `multiply`, `screen`, `overlay`, `add`), inline renaming, opacity,
 * duplication, merge-down, flatten-visible, and deletion.
 */
export function LayersPanel({
  stack,
  onSelectLayer,
  onAddLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onRenameLayer,
  onToggleVisibility,
  onSoloLayer,
  onToggleAlphaLock,
  onChangeBlendMode,
  onPreviewOpacity,
  onCommitOpacity,
  onMoveLayer,
  onReorderLayer,
  onMergeLayerDown,
  onFlattenLayers,
}: LayersPanelProps) {
  const [draggingLayerId, setDraggingLayerId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<LayerDropTarget | null>(null);

  const activeLayer = getActiveLayer(stack);
  const activeIndex = getActiveLayerIndex(stack);
  const canMoveUp = activeIndex < stack.layers.length - 1;
  const canMoveDown = activeIndex > 0;
  const canMergeDown = activeIndex > 0;
  const canFlatten = stack.layers.length > 1;
  const canDelete = stack.layers.length > 1;

  // Render layers top-to-bottom so the topmost layer appears first in the list.
  const displayLayers: Layer[] = [...stack.layers].reverse();

  const clearDragState = (): void => {
    setDraggingLayerId(null);
    setDropTarget(null);
  };

  const handleRowDragStart = (
    event: DragEvent<HTMLDivElement>,
    layerId: string,
  ): void => {
    if (stack.layers.length <= 1) {
      event.preventDefault();
      return;
    }
    setDraggingLayerId(layerId);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(LAYER_DRAG_MIME, layerId);
  };

  const handleRowDragOver = (
    event: DragEvent<HTMLDivElement>,
    targetLayerId: string,
  ): void => {
    const sourceId =
      draggingLayerId ?? event.dataTransfer.getData(LAYER_DRAG_MIME);
    if (!sourceId || sourceId === targetLayerId) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';

    const rect = event.currentTarget.getBoundingClientRect();
    const position: 'above' | 'below' =
      event.clientY < rect.top + rect.height / 2 ? 'above' : 'below';

    if (
      dropTarget?.layerId !== targetLayerId ||
      dropTarget.position !== position
    ) {
      setDropTarget({ layerId: targetLayerId, position });
    }
  };

  const handleRowDrop = (
    event: DragEvent<HTMLDivElement>,
    targetLayerId: string,
  ): void => {
    event.preventDefault();
    const sourceId =
      draggingLayerId || event.dataTransfer.getData(LAYER_DRAG_MIME);
    if (sourceId && sourceId !== targetLayerId) {
      const rect = event.currentTarget.getBoundingClientRect();
      const position: 'above' | 'below' =
        event.clientY < rect.top + rect.height / 2 ? 'above' : 'below';
      onReorderLayer(sourceId, targetLayerId, position);
    }
    clearDragState();
  };

  return (
    <section className="panel-card" aria-label="Layers">
      <div className="panel-header">
        <h2 className="panel-title">Layers</h2>
        <div className="layers-header-actions">
          <span className="panel-badge">{stack.layers.length}</span>
          {canFlatten && (
            <button
              type="button"
              className="layer-flatten-btn"
              title="Flatten all visible layers into a single layer"
              aria-label="Flatten Visible Layers"
              onClick={onFlattenLayers}
            >
              Flatten
            </button>
          )}
          <button
            type="button"
            className="layer-add-btn"
            title="Add New Layer"
            aria-label="Add New Layer"
            onClick={onAddLayer}
          >
            + Add
          </button>
        </div>
      </div>

      <div
        className="layers-list"
        role="listbox"
        aria-label="Layer Stack"
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setDropTarget(null);
          }
        }}
      >
        {displayLayers.map((layer) => {
          const isActive = layer.id === activeLayer.id;
          const isDragging = draggingLayerId === layer.id;
          const isDropAbove =
            dropTarget?.layerId === layer.id && dropTarget.position === 'above';
          const isDropBelow =
            dropTarget?.layerId === layer.id && dropTarget.position === 'below';

          return (
            <div
              key={layer.id}
              role="option"
              aria-selected={isActive}
              draggable={stack.layers.length > 1}
              className={`layer-row ${isActive ? 'is-active' : ''} ${!layer.visible ? 'is-hidden' : ''} ${isDragging ? 'is-dragging' : ''} ${isDropAbove ? 'is-drop-above' : ''} ${isDropBelow ? 'is-drop-below' : ''}`.trim()}
              onClick={() => onSelectLayer(layer.id)}
              onDragStart={(event) => handleRowDragStart(event, layer.id)}
              onDragOver={(event) => handleRowDragOver(event, layer.id)}
              onDrop={(event) => handleRowDrop(event, layer.id)}
              onDragEnd={clearDragState}
            >
              <button
                type="button"
                className={`layer-vis-btn ${layer.visible ? 'is-visible' : ''}`}
                aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                aria-pressed={layer.visible}
                title={
                  layer.visible
                    ? 'Hide Layer (Alt+Click to solo this layer)'
                    : 'Show Layer (Alt+Click to solo this layer)'
                }
                onClick={(event) => {
                  event.stopPropagation();
                  if (event.altKey) {
                    onSoloLayer(layer.id);
                  } else {
                    onToggleVisibility(layer.id, !layer.visible);
                  }
                }}
              >
                {layer.visible ? (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                ) : (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
                    <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                    <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                    <line x1="2" y1="2" x2="22" y2="22" />
                  </svg>
                )}
              </button>

              <LayerThumbnail buffer={layer.buffer} />

              <div className="layer-meta">
                <InlineEditableText
                  value={layer.name}
                  maxLength={28}
                  className="layer-name"
                  title={`${layer.name} - Double-click to rename, drag row to reorder`}
                  inputAriaLabel="Rename layer"
                  onCommit={(nextName) => onRenameLayer(layer.id, nextName)}
                />
                <div className="layer-meta-badges">
                  {layer.blendMode !== 'normal' && (
                    <span
                      className="layer-blend-badge"
                      title={`Blend Mode: ${BLEND_MODE_META[layer.blendMode].title}`}
                    >
                      {BLEND_MODE_META[layer.blendMode].badge}
                    </span>
                  )}
                  <span className="layer-opacity-label">
                    {Math.round(layer.opacity * 100)}%
                  </span>
                </div>
              </div>

              <button
                type="button"
                className={`layer-alpha-btn ${layer.alphaLock ? 'is-locked' : ''}`}
                aria-label={
                  layer.alphaLock
                    ? `Unlock alpha for ${layer.name}`
                    : `Lock alpha for ${layer.name}`
                }
                aria-pressed={layer.alphaLock}
                title={
                  layer.alphaLock
                    ? 'Alpha Lock ON - Transparent pixels are protected (click to unlock)'
                    : 'Alpha Lock OFF - Click to paint only over existing opaque pixels'
                }
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleAlphaLock(layer.id, !layer.alphaLock);
                }}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  {layer.alphaLock ? (
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  ) : (
                    <path d="M7 11V7a5 5 0 0 1 9.9-1" />
                  )}
                </svg>
              </button>
            </div>
          );
        })}
      </div>

      <div className="layer-blend-row">
        <label className="field-label" htmlFor="layer-blend-mode-select">
          Blend
        </label>
        <select
          id="layer-blend-mode-select"
          className="layer-blend-select"
          aria-label="Active Layer Blend Mode"
          title={BLEND_MODE_META[activeLayer.blendMode].title}
          value={activeLayer.blendMode}
          onChange={(event) =>
            onChangeBlendMode(
              activeLayer.id,
              event.target.value as LayerBlendMode,
            )
          }
        >
          {BLEND_MODE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <label className="field-group">
        <div className="panel-header">
          <span className="field-label">Layer Opacity</span>
          <span className="panel-badge">{Math.round(activeLayer.opacity * 100)}%</span>
        </div>
        <input
          type="range"
          className="range-slider"
          min={0}
          max={100}
          step={5}
          value={Math.round(activeLayer.opacity * 100)}
          aria-label="Active Layer Opacity"
          onChange={(event) =>
            onPreviewOpacity(activeLayer.id, Number(event.target.value) / 100)
          }
          onPointerUp={onCommitOpacity}
          onKeyUp={onCommitOpacity}
          onBlur={onCommitOpacity}
        />
      </label>

      <div className="layer-actions-bar" role="group" aria-label="Active Layer Actions">
        <button
          type="button"
          className="layer-action-btn"
          disabled={!canMoveUp}
          title="Move Layer Up"
          aria-label="Move Layer Up"
          onClick={() => onMoveLayer(activeLayer.id, 'up')}
        >
          Up
        </button>
        <button
          type="button"
          className="layer-action-btn"
          disabled={!canMoveDown}
          title="Move Layer Down"
          aria-label="Move Layer Down"
          onClick={() => onMoveLayer(activeLayer.id, 'down')}
        >
          Down
        </button>
        <button
          type="button"
          className="layer-action-btn"
          title="Duplicate Active Layer"
          aria-label="Duplicate Active Layer"
          onClick={() => onDuplicateLayer(activeLayer.id)}
        >
          Dup
        </button>
        <button
          type="button"
          className="layer-action-btn"
          disabled={!canMergeDown}
          title="Merge Active Layer Down"
          aria-label="Merge Active Layer Down"
          onClick={() => onMergeLayerDown(activeLayer.id)}
        >
          Merge
        </button>
        <button
          type="button"
          className="layer-action-btn is-danger"
          disabled={!canDelete}
          title={canDelete ? 'Delete Active Layer' : 'Cannot delete the only layer'}
          aria-label="Delete Active Layer"
          onClick={() => onDeleteLayer(activeLayer.id)}
        >
          Del
        </button>
      </div>
    </section>
  );
}
