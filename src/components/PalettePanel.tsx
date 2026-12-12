import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import type { HexColor } from '../types';

export interface PalettePanelProps {
  activeColor: HexColor;
  swatches: readonly HexColor[];
  customSwatches?: readonly HexColor[];
  onSelectColor: (color: HexColor) => void;
  onAddSwatch?: (color: HexColor) => void;
}

const FULL_HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;
const SHORT_HEX_PATTERN = /^#[0-9a-fA-F]{3}$/;

function normalizeHexInput(raw: string): HexColor | null {
  const trimmed = raw.trim();
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;

  if (FULL_HEX_PATTERN.test(withHash)) {
    return withHash.toLowerCase() as HexColor;
  }

  if (SHORT_HEX_PATTERN.test(withHash)) {
    const [, r, g, b] = withHash;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase() as HexColor;
  }

  return null;
}

/**
 * Color palette panel with active color indicator, custom hex/native color picker,
 * default pixel-art swatches, and optional saved custom swatches.
 */
export function PalettePanel({
  activeColor,
  swatches,
  customSwatches = [],
  onSelectColor,
  onAddSwatch,
}: PalettePanelProps) {
  const [hexInput, setHexInput] = useState<string>(activeColor.toUpperCase());
  const [hexError, setHexError] = useState<string | null>(null);

  useEffect(() => {
    setHexInput(activeColor.toUpperCase());
    setHexError(null);
  }, [activeColor]);

  const handleNativePickerChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const normalized = normalizeHexInput(event.target.value);
    if (normalized) {
      onSelectColor(normalized);
    }
  };

  const handleHexChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const nextValue = event.target.value;
    setHexInput(nextValue);
    setHexError(null);

    const trimmed = nextValue.trim();
    const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
    if (FULL_HEX_PATTERN.test(withHash)) {
      onSelectColor(withHash.toLowerCase() as HexColor);
    }
  };

  const handleHexSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const normalized = normalizeHexInput(hexInput);
    if (!normalized) {
      setHexError('Enter a valid hex color such as #FF5500.');
      return;
    }
    setHexError(null);
    onSelectColor(normalized);
  };

  const isAlreadySaved =
    swatches.some((color) => color.toLowerCase() === activeColor.toLowerCase()) ||
    customSwatches.some((color) => color.toLowerCase() === activeColor.toLowerCase());

  return (
    <aside className="panel-card" aria-label="Color Palette">
      <div className="panel-header">
        <h2 className="panel-title">Color Palette</h2>
        <span className="panel-badge">{activeColor.toUpperCase()}</span>
      </div>

      <div className="active-color-row">
        <div
          className="active-color-preview"
          style={{ backgroundColor: activeColor }}
          title="Open custom color picker"
        >
          <input
            type="color"
            className="native-color-input"
            value={activeColor}
            aria-label="Custom Color Picker"
            onChange={handleNativePickerChange}
          />
        </div>

        <form className="active-color-controls" onSubmit={handleHexSubmit} noValidate>
          <span className="field-label">Active Color (#RRGGBB)</span>
          <div className="hex-input-row">
            <input
              type="text"
              className="field-input"
              value={hexInput}
              maxLength={7}
              spellCheck={false}
              aria-label="Hex Color Value"
              onChange={handleHexChange}
            />
            {onAddSwatch && (
              <button
                type="button"
                className="btn-secondary"
                disabled={isAlreadySaved}
                title={
                  isAlreadySaved
                    ? 'Color is already in the palette'
                    : 'Save current color to custom swatches'
                }
                onClick={() => onAddSwatch(activeColor)}
              >
                +
              </button>
            )}
          </div>
        </form>
      </div>

      {hexError && (
        <p className="validation-error" role="alert">
          {hexError}
        </p>
      )}

      <div className="swatch-grid" role="group" aria-label="Default Color Swatches">
        {swatches.map((swatch) => {
          const isSelected = swatch.toLowerCase() === activeColor.toLowerCase();
          return (
            <button
              key={swatch}
              type="button"
              className={`swatch-btn ${isSelected ? 'is-active' : ''}`}
              style={{ backgroundColor: swatch }}
              aria-label={`Select color ${swatch.toUpperCase()}`}
              aria-pressed={isSelected}
              title={swatch.toUpperCase()}
              onClick={() => onSelectColor(swatch)}
            />
          );
        })}
      </div>

      {customSwatches.length > 0 && (
        <>
          <p className="swatch-section-label">Custom Swatches</p>
          <div className="swatch-grid" role="group" aria-label="Custom Color Swatches">
            {customSwatches.map((swatch) => {
              const isSelected = swatch.toLowerCase() === activeColor.toLowerCase();
              return (
                <button
                  key={swatch}
                  type="button"
                  className={`swatch-btn ${isSelected ? 'is-active' : ''}`}
                  style={{ backgroundColor: swatch }}
                  aria-label={`Select custom color ${swatch.toUpperCase()}`}
                  aria-pressed={isSelected}
                  title={swatch.toUpperCase()}
                  onClick={() => onSelectColor(swatch)}
                />
              );
            })}
          </div>
        </>
      )}
    </aside>
  );
}
