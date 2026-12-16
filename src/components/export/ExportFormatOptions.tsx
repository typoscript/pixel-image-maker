import type { HexColor } from '../../types';
import { EXPORT_SCALES, ICO_SIZE_CHOICES } from './exportModalUtils';

export interface ExportFormatOptionsProps {
  isIco: boolean;
  isJpeg: boolean;
  supportsQuality: boolean;
  scale: number;
  qualityPercent: number;
  icoSizes: readonly number[];
  useBackground: boolean;
  backgroundColor: HexColor;
  onChangeScale: (scale: number) => void;
  onToggleIcoSize: (size: number) => void;
  onChangeQualityPercent: (percent: number) => void;
  onChangeUseBackground: (useBackground: boolean) => void;
  onChangeBackgroundColor: (color: HexColor) => void;
}

/**
 * Format-specific export controls: scale multiplier or multi-size ICO selector,
 * lossy compression quality slider (WebP/JPEG), and transparent/solid background selector.
 */
export function ExportFormatOptions({
  isIco,
  isJpeg,
  supportsQuality,
  scale,
  qualityPercent,
  icoSizes,
  useBackground,
  backgroundColor,
  onChangeScale,
  onToggleIcoSize,
  onChangeQualityPercent,
  onChangeUseBackground,
  onChangeBackgroundColor,
}: ExportFormatOptionsProps) {
  return (
    <>
      {isIco ? (
        <div className="field-group">
          <span className="field-label">Embedded ICO Sizes (Multi-Size Favicon)</span>
          <div className="scale-grid" role="group" aria-label="ICO Sizes">
            {ICO_SIZE_CHOICES.map((size) => {
              const isChecked = icoSizes.includes(size);
              return (
                <button
                  key={size}
                  type="button"
                  className={`preset-btn ${isChecked ? 'is-active' : ''}`}
                  aria-pressed={isChecked}
                  onClick={() => onToggleIcoSize(size)}
                >
                  {size}px
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="field-group">
          <span className="field-label">Scale Multiplier</span>
          <div className="scale-grid" role="group" aria-label="Export Scale">
            {EXPORT_SCALES.map((optionScale) => (
              <button
                key={optionScale}
                type="button"
                className={`preset-btn ${scale === optionScale ? 'is-active' : ''}`}
                aria-pressed={scale === optionScale}
                onClick={() => onChangeScale(optionScale)}
              >
                {optionScale}x
              </button>
            ))}
          </div>
        </div>
      )}

      {supportsQuality && (
        <label className="field-group">
          <div className="panel-header">
            <span className="field-label">Compression Quality</span>
            <span className="panel-badge">{qualityPercent}%</span>
          </div>
          <input
            type="range"
            className="range-slider"
            min={50}
            max={100}
            step={2}
            value={qualityPercent}
            aria-label="Export Compression Quality"
            onChange={(event) => onChangeQualityPercent(Number(event.target.value))}
          />
        </label>
      )}

      <div className="field-group">
        <span className="field-label">Background</span>
        {isJpeg ? (
          <div className="bg-toggle-row">
            <input
              type="color"
              value={backgroundColor}
              aria-label="JPEG Background Color"
              onChange={(event) =>
                onChangeBackgroundColor(event.target.value.toLowerCase() as HexColor)
              }
            />
            <span className="field-label">
              Solid ({backgroundColor.toUpperCase()}) · JPEG has no transparency
            </span>
          </div>
        ) : (
          <div className="bg-toggle-row">
            <div
              className="segmented-control"
              role="group"
              aria-label="Background Mode"
            >
              <button
                type="button"
                className={`segmented-btn ${!useBackground ? 'is-active' : ''}`}
                aria-pressed={!useBackground}
                onClick={() => onChangeUseBackground(false)}
              >
                Transparent
              </button>
              <button
                type="button"
                className={`segmented-btn ${useBackground ? 'is-active' : ''}`}
                aria-pressed={useBackground}
                onClick={() => onChangeUseBackground(true)}
              >
                Solid Color
              </button>
            </div>

            {useBackground && (
              <input
                type="color"
                value={backgroundColor}
                aria-label="Export Background Color"
                onChange={(event) =>
                  onChangeBackgroundColor(event.target.value.toLowerCase() as HexColor)
                }
              />
            )}
          </div>
        )}
      </div>
    </>
  );
}
