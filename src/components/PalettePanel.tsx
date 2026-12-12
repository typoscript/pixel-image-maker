import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import type { HexColor } from '../types';

export interface PalettePanelProps {
  activeColor: HexColor;
  favoriteColors: readonly HexColor[];
  lastSavedFavoriteSlot?: number | null;
  swatches: readonly HexColor[];
  customSwatches?: readonly HexColor[];
  onSelectColor: (color: HexColor) => void;
  onSelectFavorite: (slotIndex: number) => void;
  onSaveFavorite: (slotIndex: number) => void;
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
 * Color palette panel featuring 9 keyboard-accessible favorite color slots (`1`-`9`),
 * active color indicator, custom hex/native color picker, and pixel-art swatches.
 */
export function PalettePanel({
  activeColor,
  favoriteColors,
  lastSavedFavoriteSlot = null,
  swatches,
  customSwatches = [],
  onSelectColor,
  onSelectFavorite,
  onSaveFavorite,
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

      <section className="favorite-section" aria-label="Favorite Colors">
        <div className="panel-header">
          <span className="field-label">Favorite Colors</span>
          <span
            className={`favorite-hint ${lastSavedFavoriteSlot !== null ? 'is-saved' : ''}`}
          >
            {lastSavedFavoriteSlot !== null
              ? `Saved to #${lastSavedFavoriteSlot + 1}`
              : 'Keys 1-9 · Shift+1-9'}
          </span>
        </div>

        <div className="favorite-grid" role="group" aria-label="Favorite Color Slots 1 to 9">
          {favoriteColors.map((color, index) => {
            const slotNumber = index + 1;
            const isSelected = color.toLowerCase() === activeColor.toLowerCase();
            const isJustSaved = lastSavedFavoriteSlot === index;

            return (
              <div
                key={slotNumber}
                className={`favorite-slot ${isSelected ? 'is-active' : ''} ${isJustSaved ? 'is-saved' : ''}`.trim()}
              >
                <button
                  type="button"
                  className="favorite-select-btn"
                  style={{ backgroundColor: color }}
                  aria-label={`Select favorite color ${slotNumber} (${color.toUpperCase()})`}
                  aria-pressed={isSelected}
                  title={`Key ${slotNumber} · Shift+${slotNumber} to save current color (${color.toUpperCase()}, right-click to overwrite)`}
                  onClick={() => onSelectFavorite(index)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    onSaveFavorite(index);
                  }}
                >
                  <span className="favorite-slot-badge">{slotNumber}</span>
                </button>
                <button
                  type="button"
                  className="favorite-save-btn"
                  aria-label={`Save current color to favorite slot ${slotNumber}`}
                  title={`Save current color to slot ${slotNumber} (Shift+${slotNumber})`}
                  onClick={() => onSaveFavorite(index)}
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 5v14" />
                    <path d="M5 12h14" />
                  </svg>
                </button>
              </div>
            );
          })}
        </div>
      </section>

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
