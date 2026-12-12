import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { GridDimensions, ResizeAnchor } from '../types';
import { MAX_GRID_SIZE, MIN_GRID_SIZE } from '../types';

export interface SizeSelectorProps {
  dimensions: GridDimensions;
  onChangeDimensions: (dimensions: GridDimensions, anchor: ResizeAnchor) => void;
}

const SIZE_PRESETS: readonly number[] = [8, 16, 32, 64, 100];

/**
 * Controls for selecting preset grid dimensions (`8x8` to `100x100`)
 * or applying validated custom width and height values.
 */
export function SizeSelector({ dimensions, onChangeDimensions }: SizeSelectorProps) {
  const [widthInput, setWidthInput] = useState<string>(String(dimensions.width));
  const [heightInput, setHeightInput] = useState<string>(String(dimensions.height));
  const [anchor, setAnchor] = useState<ResizeAnchor>('top-left');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setWidthInput(String(dimensions.width));
    setHeightInput(String(dimensions.height));
    setErrorMessage(null);
  }, [dimensions.width, dimensions.height]);

  const handlePresetClick = (preset: number): void => {
    setErrorMessage(null);
    setWidthInput(String(preset));
    setHeightInput(String(preset));
    onChangeDimensions({ width: preset, height: preset }, anchor);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();

    const parsedWidth = Number(widthInput.trim());
    const parsedHeight = Number(heightInput.trim());

    if (
      !Number.isInteger(parsedWidth) ||
      !Number.isInteger(parsedHeight) ||
      parsedWidth < MIN_GRID_SIZE ||
      parsedWidth > MAX_GRID_SIZE ||
      parsedHeight < MIN_GRID_SIZE ||
      parsedHeight > MAX_GRID_SIZE
    ) {
      setErrorMessage(
        `Width and height must be whole numbers between ${MIN_GRID_SIZE} and ${MAX_GRID_SIZE}.`,
      );
      return;
    }

    setErrorMessage(null);
    onChangeDimensions({ width: parsedWidth, height: parsedHeight }, anchor);
  };

  return (
    <section className="panel-card" aria-label="Canvas Size Selector">
      <div className="panel-header">
        <h2 className="panel-title">Grid Size</h2>
        <span className="panel-badge">
          {dimensions.width}x{dimensions.height}
        </span>
      </div>

      <div className="preset-grid" role="group" aria-label="Grid Size Presets">
        {SIZE_PRESETS.map((preset) => {
          const isCurrent =
            dimensions.width === preset && dimensions.height === preset;
          return (
            <button
              key={preset}
              type="button"
              className={`preset-btn ${isCurrent ? 'is-active' : ''}`}
              aria-pressed={isCurrent}
              title={`Set grid size to ${preset}x${preset}`}
              onClick={() => handlePresetClick(preset)}
            >
              {preset}x{preset}
            </button>
          );
        })}
      </div>

      <form className="size-form" onSubmit={handleSubmit} noValidate>
        <div className="size-inputs-row">
          <label className="field-group">
            <span className="field-label">Width (8-100)</span>
            <input
              type="number"
              className="field-input"
              min={MIN_GRID_SIZE}
              max={MAX_GRID_SIZE}
              step={1}
              value={widthInput}
              aria-label="Grid Width"
              onChange={(event) => {
                setWidthInput(event.target.value);
                setErrorMessage(null);
              }}
            />
          </label>
          <span className="size-times" aria-hidden="true">
            x
          </span>
          <label className="field-group">
            <span className="field-label">Height (8-100)</span>
            <input
              type="number"
              className="field-input"
              min={MIN_GRID_SIZE}
              max={MAX_GRID_SIZE}
              step={1}
              value={heightInput}
              aria-label="Grid Height"
              onChange={(event) => {
                setHeightInput(event.target.value);
                setErrorMessage(null);
              }}
            />
          </label>
        </div>

        <div className="anchor-row">
          <span className="field-label">Resize Anchor</span>
          <div className="segmented-control" role="group" aria-label="Resize Anchor">
            <button
              type="button"
              className={`segmented-btn ${anchor === 'top-left' ? 'is-active' : ''}`}
              aria-pressed={anchor === 'top-left'}
              onClick={() => setAnchor('top-left')}
            >
              Top-Left
            </button>
            <button
              type="button"
              className={`segmented-btn ${anchor === 'center' ? 'is-active' : ''}`}
              aria-pressed={anchor === 'center'}
              onClick={() => setAnchor('center')}
            >
              Center
            </button>
          </div>
        </div>

        {errorMessage && (
          <p className="validation-error" role="alert">
            {errorMessage}
          </p>
        )}

        <button type="submit" className="btn-secondary">
          Apply Custom Size
        </button>
      </form>
    </section>
  );
}
