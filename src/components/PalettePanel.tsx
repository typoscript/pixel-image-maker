import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { isValidHexColor, normalizeHexColor } from '../engine/colorUtils';
import type { HexColor } from '../types';

export interface PalettePanelProps {
  activeColor: HexColor;
  favoriteColors: readonly HexColor[];
  lastSavedFavoriteSlot?: number | null;
  isDefaultFavorites?: boolean;
  swatches: readonly HexColor[];
  customSwatches?: readonly HexColor[];
  onSelectColor: (color: HexColor) => void;
  onSelectFavorite: (slotIndex: number) => void;
  onSaveFavorite: (slotIndex: number, nextColor?: HexColor) => void;
  onResetFavorites?: () => void;
  onAddSwatch?: (color: HexColor) => void;
}

/**
 * Color palette panel featuring 9 keyboard-accessible favorite color slots (`1`-`9`)
 * with inline direct color pickers, active color controls, and pixel-art swatches.
 */
export function PalettePanel({
  activeColor,
  favoriteColors,
  lastSavedFavoriteSlot = null,
  isDefaultFavorites = true,
  swatches,
  customSwatches = [],
  onSelectColor,
  onSelectFavorite,
  onSaveFavorite,
  onResetFavorites,
  onAddSwatch,
}: PalettePanelProps) {
  const favoritePickerRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [hexInput, setHexInput] = useState<string>(activeColor.toUpperCase());
  const [hexError, setHexError] = useState<string | null>(null);

  useEffect(() => {
    setHexInput(activeColor.toUpperCase());
    setHexError(null);
  }, [activeColor]);

  const handleNativePickerChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const normalized = normalizeHexColor(event.target.value);
    if (normalized) {
      onSelectColor(normalized);
    }
  };

  const handleFavoritePickerChange = (
    slotIndex: number,
    event: ChangeEvent<HTMLInputElement>,
  ): void => {
    const normalized = normalizeHexColor(event.target.value);
    if (normalized) {
      onSaveFavorite(slotIndex, normalized);
    }
  };

  const openFavoritePicker = (slotIndex: number): void => {
    favoritePickerRefs.current[slotIndex]?.click();
  };

  const handleHexChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const nextValue = event.target.value;
    setHexInput(nextValue);
    setHexError(null);

    const trimmed = nextValue.trim();
    const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
    if (isValidHexColor(withHash)) {
      onSelectColor(withHash.toLowerCase() as HexColor);
    }
  };

  const handleHexSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const normalized = normalizeHexColor(hexInput);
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
          <div className="layers-header-actions">
            <span
              className={`favorite-hint ${lastSavedFavoriteSlot !== null ? 'is-saved' : ''}`}
            >
              {lastSavedFavoriteSlot !== null
                ? `Updated #${lastSavedFavoriteSlot + 1}`
                : 'Keys 1-9'}
            </span>
            {onResetFavorites && !isDefaultFavorites && (
              <button
                type="button"
                className="link-action-btn"
                title="Reset favorite colors to Rainbow + Black/White defaults"
                onClick={onResetFavorites}
              >
                Reset
              </button>
            )}
          </div>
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
                  title={
                    isSelected
                      ? `Key ${slotNumber} · Click to open color picker · Shift+${slotNumber} to save current color (${color.toUpperCase()})`
                      : `Key ${slotNumber} · Click to select · Click again or edit icon to pick color · Shift+${slotNumber} to save current color (${color.toUpperCase()})`
                  }
                  onClick={() => {
                    if (isSelected) {
                      openFavoritePicker(index);
                    } else {
                      onSelectFavorite(index);
                    }
                  }}
                  onDoubleClick={() => openFavoritePicker(index)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    onSaveFavorite(index);
                  }}
                >
                  <span className="favorite-slot-badge">{slotNumber}</span>
                </button>

                <label
                  className="favorite-edit-btn"
                  title={`Pick a color for slot ${slotNumber} (Shift+${slotNumber} saves active color)`}
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                  </svg>
                  <input
                    ref={(element) => {
                      favoritePickerRefs.current[index] = element;
                    }}
                    type="color"
                    className="native-color-input"
                    value={color}
                    aria-label={`Pick color for favorite slot ${slotNumber}`}
                    onChange={(event) => handleFavoritePickerChange(index, event)}
                  />
                </label>
              </div>
            );
          })}
        </div>
      </section>

      <div className="active-color-row">
        <label
          className="active-color-preview"
          style={{ backgroundColor: activeColor }}
          title={`Active Color (${activeColor.toUpperCase()}) - Click to open color picker`}
        >
          <span className="active-color-picker-badge" aria-hidden="true">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
            </svg>
          </span>
          <input
            type="color"
            className="native-color-input"
            value={activeColor}
            aria-label="Custom Color Picker"
            onChange={handleNativePickerChange}
          />
        </label>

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
