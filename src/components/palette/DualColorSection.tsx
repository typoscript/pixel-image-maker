import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { isValidHexColor, normalizeHexColor } from '../../engine/colorUtils';
import type { HexColor } from '../../types';

export interface DualColorSectionProps {
  activeColor: HexColor;
  secondaryColor: HexColor;
  isAlreadySaved: boolean;
  onSelectColor: (color: HexColor) => void;
  onSelectSecondaryColor: (color: HexColor) => void;
  onSwapColors: () => void;
  onResetDefaultColors: () => void;
  onCommitRecentColor?: (color: HexColor) => void;
  onAddSwatch?: (color: HexColor) => void;
}

/**
 * Overlapping Foreground/Background dual color slots (`X` swap, Black/White reset),
 * validated `#RRGGBB` hex input form, and custom swatch save action.
 */
export function DualColorSection({
  activeColor,
  secondaryColor,
  isAlreadySaved,
  onSelectColor,
  onSelectSecondaryColor,
  onSwapColors,
  onResetDefaultColors,
  onCommitRecentColor,
  onAddSwatch,
}: DualColorSectionProps) {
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

  const handleSecondaryPickerChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const normalized = normalizeHexColor(event.target.value);
    if (normalized) {
      onSelectSecondaryColor(normalized);
    }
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
    onCommitRecentColor?.(normalized);
  };

  return (
    <>
      <div className="active-color-row">
        <div
          className="dual-color-widget"
          aria-label="Foreground and Background Colors"
        >
          <label
            className="dual-color-swatch is-secondary"
            style={{ backgroundColor: secondaryColor }}
            title={`Background / Secondary Color (${secondaryColor.toUpperCase()}) - Click to pick (Right-click any swatch to set)`}
          >
            <input
              type="color"
              className="native-color-input"
              value={secondaryColor}
              aria-label="Background Color Picker"
              onChange={handleSecondaryPickerChange}
            />
          </label>

          <label
            className="dual-color-swatch is-primary"
            style={{ backgroundColor: activeColor }}
            title={`Foreground / Active Color (${activeColor.toUpperCase()}) - Click to pick`}
          >
            <input
              type="color"
              className="native-color-input"
              value={activeColor}
              aria-label="Foreground Color Picker"
              onChange={handleNativePickerChange}
            />
          </label>

          <button
            type="button"
            className="dual-color-swap-btn"
            title="Swap Foreground & Background colors (X)"
            aria-label="Swap Foreground and Background Colors"
            onClick={onSwapColors}
          >
            ⇄
          </button>

          <button
            type="button"
            className="dual-color-reset-btn"
            title="Reset Foreground & Background to Black / White"
            aria-label="Reset Foreground and Background to Black and White"
            onClick={onResetDefaultColors}
          >
            <span className="dual-reset-fg" aria-hidden="true" />
            <span className="dual-reset-bg" aria-hidden="true" />
          </button>
        </div>

        <form className="active-color-controls" onSubmit={handleHexSubmit} noValidate>
          <div className="active-color-label-row">
            <span className="field-label">FG / BG</span>
            <span className="favorite-hint">X Swap</span>
          </div>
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
                onClick={() => {
                  onAddSwatch(activeColor);
                  onCommitRecentColor?.(activeColor);
                }}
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
    </>
  );
}
