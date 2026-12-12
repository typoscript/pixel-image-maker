import { memo, useEffect, useRef, useState } from 'react';
import { renderPixelBufferToCanvas } from '../engine/canvasRenderer';
import { getActiveLayer, getActiveLayerIndex } from '../engine/layers';
import type { Layer, LayerStack, PixelBuffer } from '../types';

export interface LayersPanelProps {
  stack: LayerStack;
  onSelectLayer: (layerId: string) => void;
  onAddLayer: () => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onRenameLayer: (layerId: string, nextName: string) => void;
  onToggleVisibility: (layerId: string, visible: boolean) => void;
  onChangeOpacity: (layerId: string, opacity: number) => void;
  onMoveLayer: (layerId: string, direction: 'up' | 'down') => void;
  onMergeLayerDown: (layerId: string) => void;
}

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
 * Displays layers top-to-bottom with live thumbnails, visibility toggles,
 * inline renaming, ordering, duplication, merge-down, deletion, and opacity control.
 */
export function LayersPanel({
  stack,
  onSelectLayer,
  onAddLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onRenameLayer,
  onToggleVisibility,
  onChangeOpacity,
  onMoveLayer,
  onMergeLayerDown,
}: LayersPanelProps) {
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState<string>('');
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingLayerId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [editingLayerId]);

  const activeLayer = getActiveLayer(stack);
  const activeIndex = getActiveLayerIndex(stack);
  const canMoveUp = activeIndex < stack.layers.length - 1;
  const canMoveDown = activeIndex > 0;
  const canMergeDown = activeIndex > 0;
  const canDelete = stack.layers.length > 1;

  // Render layers top-to-bottom so the topmost layer appears first in the list.
  const displayLayers: Layer[] = [...stack.layers].reverse();

  const startRename = (layer: Layer): void => {
    setEditingLayerId(layer.id);
    setDraftName(layer.name);
  };

  const commitRename = (layerId: string): void => {
    const trimmed = draftName.trim();
    if (trimmed) {
      onRenameLayer(layerId, trimmed);
    }
    setEditingLayerId(null);
  };

  return (
    <section className="panel-card" aria-label="Layers">
      <div className="panel-header">
        <h2 className="panel-title">Layers</h2>
        <div className="layers-header-actions">
          <span className="panel-badge">{stack.layers.length}</span>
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

      <div className="layers-list" role="listbox" aria-label="Layer Stack">
        {displayLayers.map((layer) => {
          const isActive = layer.id === activeLayer.id;
          const isEditing = editingLayerId === layer.id;

          return (
            <div
              key={layer.id}
              role="option"
              aria-selected={isActive}
              className={`layer-row ${isActive ? 'is-active' : ''} ${!layer.visible ? 'is-hidden' : ''}`.trim()}
              onClick={() => onSelectLayer(layer.id)}
            >
              <button
                type="button"
                className={`layer-vis-btn ${layer.visible ? 'is-visible' : ''}`}
                aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                aria-pressed={layer.visible}
                title={layer.visible ? 'Hide Layer' : 'Show Layer'}
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleVisibility(layer.id, !layer.visible);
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
                {isEditing ? (
                  <input
                    ref={renameInputRef}
                    type="text"
                    className="inline-rename-input"
                    value={draftName}
                    maxLength={28}
                    aria-label="Rename layer"
                    onClick={(event) => event.stopPropagation()}
                    onChange={(event) => setDraftName(event.target.value)}
                    onBlur={() => commitRename(layer.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        commitRename(layer.id);
                      } else if (event.key === 'Escape') {
                        event.preventDefault();
                        setEditingLayerId(null);
                      }
                    }}
                  />
                ) : (
                  <span
                    className="layer-name"
                    title={`${layer.name} - Double-click to rename`}
                    onDoubleClick={(event) => {
                      event.stopPropagation();
                      startRename(layer);
                    }}
                  >
                    {layer.name}
                  </span>
                )}
                <span className="layer-opacity-label">
                  {Math.round(layer.opacity * 100)}%
                </span>
              </div>
            </div>
          );
        })}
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
            onChangeOpacity(activeLayer.id, Number(event.target.value) / 100)
          }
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
