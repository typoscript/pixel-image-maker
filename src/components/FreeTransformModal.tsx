import { useEffect, useMemo, useRef, useState } from 'react';
import { computeBasePixelScale } from '../constants/editor';
import { renderLayerStackToCanvas } from '../engine/canvasRenderer';
import {
  MAX_TRANSFORM_DIMENSION,
  applyFreeTransformToBuffer,
  applyFreeTransformToSelection,
  extractBufferTransformSource,
  normalizeAngleDegrees,
} from '../engine/freeTransform';
import { getActiveLayer } from '../engine/layers';
import { getTranslatedSelectionPoints } from '../engine/selection';
import type {
  FreeTransformAlgorithm,
  LayerStack,
  PixelBuffer,
  PixelSelection,
} from '../types';
import { Modal } from './Modal';

export interface FreeTransformModalProps {
  isOpen: boolean;
  layerStack: LayerStack;
  selection: PixelSelection | null;
  defaultAlgorithm: FreeTransformAlgorithm;
  onClose: () => void;
  onChangeDefaultAlgorithm: (algorithm: FreeTransformAlgorithm) => void;
  onApplyToSelection: (nextSelection: PixelSelection, summary: string) => void;
  onApplyToLayer: (nextBuffer: PixelBuffer, summary: string) => void;
}

const ANGLE_PRESETS: readonly number[] = [-45, -30, -15, 0, 15, 30, 45];
const SCALE_PRESETS: readonly number[] = [50, 100, 150, 200];

/**
 * Interactive Pixel-Art Free Transform modal providing crisp Nearest-Neighbor scaling
 * and RotSprite / Nearest arbitrary-angle rotation with live composited preview
 * for either the active selection or the entire active layer.
 */
export function FreeTransformModal({
  isOpen,
  layerStack,
  selection,
  defaultAlgorithm,
  onClose,
  onChangeDefaultAlgorithm,
  onApplyToSelection,
  onApplyToLayer,
}: FreeTransformModalProps) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [angleDeg, setAngleDeg] = useState<number>(0);
  const [scaleXPct, setScaleXPct] = useState<number>(100);
  const [scaleYPct, setScaleYPct] = useState<number>(100);
  const [lockAspect, setLockAspect] = useState<boolean>(true);
  const [algorithm, setAlgorithm] = useState<FreeTransformAlgorithm>(defaultAlgorithm);

  const activeLayer = getActiveLayer(layerStack);
  const hasSelection = selection !== null;

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    if (selection?.transform) {
      const initScaleX = Math.round(selection.transform.scaleX * 100);
      const initScaleY = Math.round(selection.transform.scaleY * 100);
      setAngleDeg(Math.round(selection.transform.angleDeg));
      setScaleXPct(initScaleX);
      setScaleYPct(initScaleY);
      setLockAspect(initScaleX === initScaleY);
      setAlgorithm(selection.transform.algorithm);
    } else {
      setAngleDeg(0);
      setScaleXPct(100);
      setScaleYPct(100);
      setLockAspect(true);
      setAlgorithm(defaultAlgorithm);
    }
  }, [isOpen, selection, defaultAlgorithm]);

  const cachedLayerSource = useMemo(() => {
    if (!isOpen || hasSelection) {
      return null;
    }
    return extractBufferTransformSource(activeLayer.buffer);
  }, [isOpen, hasSelection, activeLayer.buffer]);

  const sourceDimensions = useMemo(() => {
    if (selection?.transform) {
      return {
        width: selection.transform.source.width,
        height: selection.transform.source.height,
      };
    }
    if (selection) {
      const pts = getTranslatedSelectionPoints(selection);
      if (pts.length === 0) {
        return { width: 1, height: 1 };
      }
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      return {
        width: Math.max(1, maxX - minX + 1),
        height: Math.max(1, maxY - minY + 1),
      };
    }
    if (cachedLayerSource) {
      return {
        width: cachedLayerSource.source.width,
        height: cachedLayerSource.source.height,
      };
    }
    return { width: activeLayer.buffer.width, height: activeLayer.buffer.height };
  }, [selection, cachedLayerSource, activeLayer.buffer.width, activeLayer.buffer.height]);

  const scaleX = scaleXPct / 100;
  const scaleY = scaleYPct / 100;

  const targetPixelWidth = Math.max(
    1,
    Math.min(MAX_TRANSFORM_DIMENSION, Math.round(sourceDimensions.width * scaleX)),
  );
  const targetPixelHeight = Math.max(
    1,
    Math.min(MAX_TRANSFORM_DIMENSION, Math.round(sourceDimensions.height * scaleY)),
  );

  const transformedSelection = useMemo(() => {
    if (!isOpen || !selection) {
      return null;
    }
    return applyFreeTransformToSelection(activeLayer.buffer, selection, {
      scaleX,
      scaleY,
      angleDeg,
      algorithm,
    });
  }, [isOpen, selection, activeLayer.buffer, scaleX, scaleY, angleDeg, algorithm]);

  const transformedLayerResult = useMemo(() => {
    if (!isOpen || selection) {
      return null;
    }
    return applyFreeTransformToBuffer(
      activeLayer.buffer,
      {
        scaleX,
        scaleY,
        angleDeg,
        algorithm,
      },
      cachedLayerSource,
    );
  }, [isOpen, selection, activeLayer.buffer, scaleX, scaleY, angleDeg, algorithm, cachedLayerSource]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const canvas = previewCanvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const previewScale = Math.max(
      1,
      Math.min(
        computeBasePixelScale(layerStack.width, layerStack.height),
        Math.floor(240 / Math.max(layerStack.width, layerStack.height)),
      ),
    );

    if (transformedSelection) {
      renderLayerStackToCanvas(
        ctx,
        layerStack,
        {
          pixelScale: previewScale,
          showGrid: false,
          selectionOverlay: {
            points: getTranslatedSelectionPoints(transformedSelection),
            floatingPixels: transformedSelection.floatingPixels,
          },
        },
        transformedSelection.baseLayerBuffer,
      );
      return;
    }

    renderLayerStackToCanvas(
      ctx,
      layerStack,
      {
        pixelScale: previewScale,
        showGrid: false,
      },
      transformedLayerResult?.buffer ?? activeLayer.buffer,
    );
  }, [
    isOpen,
    layerStack,
    transformedSelection,
    transformedLayerResult,
    activeLayer.buffer,
  ]);

  const isNeutral = angleDeg === 0 && scaleXPct === 100 && scaleYPct === 100;
  const canApply = hasSelection
    ? transformedSelection !== null && (!isNeutral || Boolean(selection?.transform))
    : Boolean(transformedLayerResult?.changed);

  const handleScaleXChange = (nextPct: number): void => {
    const clamped = Math.max(10, Math.min(400, Math.round(nextPct)));
    setScaleXPct(clamped);
    if (lockAspect) {
      setScaleYPct(clamped);
    }
  };

  const handleScaleYChange = (nextPct: number): void => {
    const clamped = Math.max(10, Math.min(400, Math.round(nextPct)));
    setScaleYPct(clamped);
    if (lockAspect) {
      setScaleXPct(clamped);
    }
  };

  const handleSelectAlgorithm = (nextAlgorithm: FreeTransformAlgorithm): void => {
    setAlgorithm(nextAlgorithm);
    onChangeDefaultAlgorithm(nextAlgorithm);
  };

  const handleReset = (): void => {
    setAngleDeg(0);
    setScaleXPct(100);
    setScaleYPct(100);
  };

  const handleApply = (): void => {
    const algoLabel = algorithm === 'rotsprite' ? 'RotSprite' : 'Nearest';
    const parts: string[] = [];
    if (scaleXPct !== 100 || scaleYPct !== 100) {
      parts.push(
        scaleXPct === scaleYPct
          ? `Scaled ${scaleXPct}% (${targetPixelWidth}x${targetPixelHeight})`
          : `Scaled ${scaleXPct}%×${scaleYPct}% (${targetPixelWidth}x${targetPixelHeight})`,
      );
    }
    if (angleDeg !== 0) {
      parts.push(`Rotated ${angleDeg}° (${algoLabel})`);
    }
    const summary =
      parts.length > 0
        ? parts.join(' · ')
        : `Reset transform (${sourceDimensions.width}x${sourceDimensions.height})`;

    if (transformedSelection) {
      onApplyToSelection(transformedSelection, `${summary} (selection)`);
      onClose();
      return;
    }

    if (transformedLayerResult && transformedLayerResult.changed) {
      onApplyToLayer(transformedLayerResult.buffer, `${summary} (layer)`);
      onClose();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      title="Free Transform (Scale & RotSprite Rotate)"
      titleId="free-transform-modal-title"
      closeLabel="Close Free Transform Dialog"
      wide
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn-secondary"
            disabled={isNeutral}
            onClick={handleReset}
          >
            Reset
          </button>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!canApply}
            onClick={handleApply}
          >
            Apply
          </button>
        </>
      }
    >
      <div className="adjust-modal-grid">
        <div className="adjust-preview-pane">
          <div className="panel-header">
            <span className="field-label">Live Preview</span>
            <span className="panel-badge">
              {hasSelection
                ? `Selection (${sourceDimensions.width}x${sourceDimensions.height})`
                : activeLayer.name}
            </span>
          </div>
          <div className="adjust-preview-stage">
            <canvas ref={previewCanvasRef} className="adjust-preview-canvas" />
          </div>
          <p className="adjust-preview-meta">
            {targetPixelWidth}x{targetPixelHeight} px · {angleDeg}° ·{' '}
            {algorithm === 'rotsprite' ? 'RotSprite (8x EPX)' : 'Nearest-Neighbor'}
          </p>
        </div>

        <div className="adjust-controls-pane">
          <div className="field-group">
            <span className="field-label">Rotation Algorithm</span>
            <div className="segmented-control" role="group" aria-label="Transform Algorithm">
              <button
                type="button"
                className={`segmented-btn ${algorithm === 'rotsprite' ? 'is-active' : ''}`}
                aria-pressed={algorithm === 'rotsprite'}
                onClick={() => handleSelectAlgorithm('rotsprite')}
              >
                RotSprite (Clean)
              </button>
              <button
                type="button"
                className={`segmented-btn ${algorithm === 'nearest' ? 'is-active' : ''}`}
                aria-pressed={algorithm === 'nearest'}
                onClick={() => handleSelectAlgorithm('nearest')}
              >
                Nearest-Neighbor
              </button>
            </div>
          </div>

          <div className="field-group">
            <div className="panel-header">
              <span className="field-label">Rotation Angle</span>
              <span className="panel-badge">
                {angleDeg > 0 ? `+${angleDeg}°` : `${angleDeg}°`}
              </span>
            </div>
            <div className="transform-slider-row">
              <input
                type="range"
                className="range-slider"
                min={-180}
                max={180}
                step={1}
                value={angleDeg}
                aria-label="Rotation Angle Degrees"
                onChange={(event) =>
                  setAngleDeg(Math.round(normalizeAngleDegrees(Number(event.target.value))))
                }
              />
              <input
                type="number"
                className="text-input transform-num-input"
                min={-180}
                max={180}
                step={1}
                value={angleDeg}
                aria-label="Rotation Angle Input"
                onChange={(event) => {
                  const parsed = Number(event.target.value);
                  if (Number.isFinite(parsed)) {
                    setAngleDeg(Math.round(normalizeAngleDegrees(parsed)));
                  }
                }}
              />
            </div>
            <div className="transform-preset-row" role="group" aria-label="Angle Presets">
              {ANGLE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`preset-btn transform-chip ${angleDeg === preset ? 'is-active' : ''}`}
                  onClick={() => setAngleDeg(preset)}
                >
                  {preset > 0 ? `+${preset}°` : `${preset}°`}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <div className="panel-header">
              <span className="field-label">Scale (Nearest-Neighbor)</span>
              <label className="transform-aspect-toggle">
                <input
                  type="checkbox"
                  checked={lockAspect}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setLockAspect(checked);
                    if (checked) {
                      setScaleYPct(scaleXPct);
                    }
                  }}
                />
                <span>Lock Aspect</span>
              </label>
            </div>

            <div className="transform-scale-axis">
              <div className="panel-header">
                <span className="transform-axis-label">Width</span>
                <span className="panel-badge">
                  {scaleXPct}% ({targetPixelWidth}px)
                </span>
              </div>
              <input
                type="range"
                className="range-slider"
                min={25}
                max={400}
                step={5}
                value={scaleXPct}
                aria-label="Scale Width Percent"
                onChange={(event) => handleScaleXChange(Number(event.target.value))}
              />
            </div>

            <div className="transform-scale-axis">
              <div className="panel-header">
                <span className="transform-axis-label">Height</span>
                <span className="panel-badge">
                  {scaleYPct}% ({targetPixelHeight}px)
                </span>
              </div>
              <input
                type="range"
                className="range-slider"
                min={25}
                max={400}
                step={5}
                value={scaleYPct}
                aria-label="Scale Height Percent"
                onChange={(event) => handleScaleYChange(Number(event.target.value))}
              />
            </div>

            <div className="transform-preset-row" role="group" aria-label="Scale Presets">
              {SCALE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`preset-btn transform-chip ${
                    scaleXPct === preset && scaleYPct === preset ? 'is-active' : ''
                  }`}
                  onClick={() => {
                    setScaleXPct(preset);
                    setScaleYPct(preset);
                  }}
                >
                  {preset}%
                </button>
              ))}
            </div>
          </div>

          <p className="adjust-hint">
            <strong>RotSprite</strong> upscales 8x via Scale2x (EPX) before rotating to
            keep diagonal outlines sharp. You can also drag selection handles directly on
            the canvas.
          </p>
        </div>
      </div>
    </Modal>
  );
}
