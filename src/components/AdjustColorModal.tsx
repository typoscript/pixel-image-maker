import { useEffect, useMemo, useRef, useState } from 'react';
import { computeBasePixelScale } from '../constants/editor';
import { renderLayerStackToCanvas } from '../engine/canvasRenderer';
import {
  DEFAULT_HSL_ADJUSTMENT,
  adjustBufferHsl,
} from '../engine/colorAdjust';
import type { HslAdjustmentOptions } from '../engine/colorAdjust';
import { getActiveLayer } from '../engine/layers';
import type { GridPoint, LayerStack, PixelBuffer } from '../types';
import { Modal } from './Modal';

export interface AdjustColorModalProps {
  isOpen: boolean;
  layerStack: LayerStack;
  maskPoints: readonly GridPoint[] | null;
  onClose: () => void;
  onApply: (adjustedBuffer: PixelBuffer, adjustedCount: number) => void;
}

/**
 * Interactive Hue / Saturation / Lightness batch adjustment modal with live
 * composited pixel preview for the active layer or active selection.
 */
export function AdjustColorModal({
  isOpen,
  layerStack,
  maskPoints,
  onClose,
  onApply,
}: AdjustColorModalProps) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [options, setOptions] = useState<HslAdjustmentOptions>(DEFAULT_HSL_ADJUSTMENT);

  useEffect(() => {
    if (isOpen) {
      setOptions(DEFAULT_HSL_ADJUSTMENT);
    }
  }, [isOpen]);

  const activeLayer = getActiveLayer(layerStack);
  const adjustedResult = useMemo(
    () => adjustBufferHsl(activeLayer.buffer, options, maskPoints),
    [activeLayer.buffer, options, maskPoints],
  );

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

    renderLayerStackToCanvas(
      ctx,
      layerStack,
      {
        pixelScale: previewScale,
        showGrid: false,
      },
      adjustedResult.buffer,
    );
  }, [isOpen, layerStack, adjustedResult.buffer]);

  const isNeutral =
    options.hueShift === 0 &&
    options.saturationShift === 0 &&
    options.lightnessShift === 0;
  const hasScope = Boolean(maskPoints && maskPoints.length > 0);

  const formatSigned = (value: number, suffix: string): string =>
    value > 0 ? `+${value}${suffix}` : `${value}${suffix}`;

  return (
    <Modal
      isOpen={isOpen}
      title="Adjust Hue / Saturation / Lightness"
      titleId="adjust-color-modal-title"
      closeLabel="Close Color Adjustment Dialog"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn-secondary"
            disabled={isNeutral}
            onClick={() => setOptions(DEFAULT_HSL_ADJUSTMENT)}
          >
            Reset
          </button>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!adjustedResult.changed}
            onClick={() => {
              onApply(adjustedResult.buffer, adjustedResult.adjustedCount);
              onClose();
            }}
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
              {hasScope ? `Selection (${maskPoints?.length ?? 0} px)` : activeLayer.name}
            </span>
          </div>
          <div className="adjust-preview-stage">
            <canvas ref={previewCanvasRef} className="adjust-preview-canvas" />
          </div>
          <p className="adjust-preview-meta">
            {adjustedResult.changed
              ? `${adjustedResult.adjustedCount} opaque pixel${adjustedResult.adjustedCount === 1 ? '' : 's'} updated`
              : 'Move any slider to preview color adjustments.'}
          </p>
        </div>

        <div className="adjust-controls-pane">
          <label className="field-group">
            <div className="panel-header">
              <span className="field-label">Hue</span>
              <span className="panel-badge">{formatSigned(options.hueShift, '°')}</span>
            </div>
            <input
              type="range"
              className="range-slider hsl-hue-slider"
              min={-180}
              max={180}
              step={1}
              value={options.hueShift}
              aria-label="Hue Shift"
              onChange={(event) =>
                setOptions((prev) => ({
                  ...prev,
                  hueShift: Number(event.target.value),
                }))
              }
            />
          </label>

          <label className="field-group">
            <div className="panel-header">
              <span className="field-label">Saturation</span>
              <span className="panel-badge">
                {formatSigned(options.saturationShift, '%')}
              </span>
            </div>
            <input
              type="range"
              className="range-slider"
              min={-100}
              max={100}
              step={1}
              value={options.saturationShift}
              aria-label="Saturation Shift"
              onChange={(event) =>
                setOptions((prev) => ({
                  ...prev,
                  saturationShift: Number(event.target.value),
                }))
              }
            />
          </label>

          <label className="field-group">
            <div className="panel-header">
              <span className="field-label">Lightness</span>
              <span className="panel-badge">
                {formatSigned(options.lightnessShift, '%')}
              </span>
            </div>
            <input
              type="range"
              className="range-slider"
              min={-100}
              max={100}
              step={1}
              value={options.lightnessShift}
              aria-label="Lightness Shift"
              onChange={(event) =>
                setOptions((prev) => ({
                  ...prev,
                  lightnessShift: Number(event.target.value),
                }))
              }
            />
          </label>

          <p className="adjust-hint">
            Transparent pixels are always preserved. Press <strong>Apply</strong> to
            commit as a single Undo step.
          </p>
        </div>
      </div>
    </Modal>
  );
}
