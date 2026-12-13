import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  CANVAS_COLORS_PRESET_ID,
  PALETTE_PRESETS,
  PALETTE_PRESET_STORAGE_KEY,
} from '../constants/palettes';
import {
  hexToHsl,
  hslToHex,
  isValidHexColor,
  normalizeHexColor,
} from '../engine/colorUtils';
import type { HslColor } from '../engine/colorUtils';
import type { ExtractedColorEntry } from '../engine/paletteTools';
import type { HexColor } from '../types';

export interface PalettePanelProps {
  activeColor: HexColor;
  secondaryColor: HexColor;
  recentColors?: readonly HexColor[];
  favoriteColors: readonly HexColor[];
  lastSavedFavoriteSlot?: number | null;
  isDefaultFavorites?: boolean;
  swatches: readonly HexColor[];
  canvasColors?: readonly ExtractedColorEntry[];
  customSwatches?: readonly HexColor[];
  hasSelection?: boolean;
  canReplaceColor?: boolean;
  onSelectColor: (color: HexColor) => void;
  onSelectSecondaryColor: (color: HexColor) => void;
  onSwapColors: () => void;
  onResetDefaultColors: () => void;
  onCommitRecentColor?: (color: HexColor) => void;
  onSelectFavorite: (slotIndex: number) => void;
  onSaveFavorite: (slotIndex: number, nextColor?: HexColor) => void;
  onResetFavorites?: () => void;
  onAddSwatch?: (color: HexColor) => void;
  onReplaceColor?: (sourceColor: HexColor, targetColor: HexColor) => void;
}

function loadSavedPresetId(): string {
  const defaultId = PALETTE_PRESETS[0]?.id ?? 'default-32';
  if (typeof window === 'undefined') {
    return defaultId;
  }
  try {
    const saved = window.localStorage.getItem(PALETTE_PRESET_STORAGE_KEY);
    if (
      saved &&
      (saved === CANVAS_COLORS_PRESET_ID ||
        PALETTE_PRESETS.some((preset) => preset.id === saved))
    ) {
      return saved;
    }
    return defaultId;
  } catch {
    return defaultId;
  }
}

/**
 * Color palette panel featuring 9 keyboard-accessible favorite color slots (`1`-`9`),
 * Foreground/Background dual color slots (`X` swap), live HSL sliders, recent colors,
 * curated pixel-art palette presets, live canvas color extraction, custom swatches,
 * and a scoped Color Replace utility.
 */
export function PalettePanel({
  activeColor,
  secondaryColor,
  recentColors = [],
  favoriteColors,
  lastSavedFavoriteSlot = null,
  isDefaultFavorites = true,
  swatches,
  canvasColors = [],
  customSwatches = [],
  hasSelection = false,
  canReplaceColor = true,
  onSelectColor,
  onSelectSecondaryColor,
  onSwapColors,
  onResetDefaultColors,
  onCommitRecentColor,
  onSelectFavorite,
  onSaveFavorite,
  onResetFavorites,
  onAddSwatch,
  onReplaceColor,
}: PalettePanelProps) {
  const favoritePickerRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [hexInput, setHexInput] = useState<string>(activeColor.toUpperCase());
  const [hexError, setHexError] = useState<string | null>(null);
  const [hsl, setHsl] = useState<HslColor>(() => hexToHsl(activeColor));
  const [selectedPresetId, setSelectedPresetId] = useState<string>(loadSavedPresetId);
  const [isReplaceOpen, setIsReplaceOpen] = useState<boolean>(false);
  const [replaceFrom, setReplaceFrom] = useState<HexColor>('#000000');
  const [replaceTo, setReplaceTo] = useState<HexColor>(activeColor);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      window.localStorage.setItem(PALETTE_PRESET_STORAGE_KEY, selectedPresetId);
    } catch {
      // Ignore storage quota or private-mode restrictions.
    }
  }, [selectedPresetId]);

  const activePresetSwatches = useMemo<readonly HexColor[]>(() => {
    if (selectedPresetId === CANVAS_COLORS_PRESET_ID) {
      return canvasColors.map((entry) => entry.color);
    }
    const preset = PALETTE_PRESETS.find((item) => item.id === selectedPresetId);
    return preset ? preset.colors : swatches;
  }, [selectedPresetId, canvasColors, swatches]);

  const canvasColorCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of canvasColors) {
      map.set(entry.color.toLowerCase(), entry.count);
    }
    return map;
  }, [canvasColors]);

  const handleToggleReplacePanel = (): void => {
    setIsReplaceOpen((prev) => {
      const next = !prev;
      if (next) {
        const defaultFrom = canvasColors[0]?.color ?? activeColor;
        setReplaceFrom(defaultFrom);
        setReplaceTo(activeColor);
      }
      return next;
    });
  };

  useEffect(() => {
    setHexInput(activeColor.toUpperCase());
    setHexError(null);
    setHsl((prev) => {
      // Preserve user's hue/saturation slider position when hex matches current HSL
      // (prevents hue jumping to 0 when dragging Lightness to 0% or 100%).
      if (hslToHex(prev.h, prev.s, prev.l) === activeColor.toLowerCase()) {
        return prev;
      }
      const next = hexToHsl(activeColor);
      return {
        h: next.s === 0 ? prev.h : next.h,
        s: next.l === 0 || next.l === 100 ? prev.s : next.s,
        l: next.l,
      };
    });
  }, [activeColor]);

  const handleHslSliderChange = (channel: 'h' | 's' | 'l', value: number): void => {
    const nextHsl: HslColor = {
      ...hsl,
      [channel]: value,
    };
    setHsl(nextHsl);
    onSelectColor(hslToHex(nextHsl.h, nextHsl.s, nextHsl.l));
  };

  const selectDiscreteColor = (color: HexColor): void => {
    onSelectColor(color);
    onCommitRecentColor?.(color);
  };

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
    selectDiscreteColor(normalized);
  };

  const isAlreadySaved =
    activePresetSwatches.some(
      (color) => color.toLowerCase() === activeColor.toLowerCase(),
    ) ||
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
        <div className="dual-color-widget" aria-label="Foreground and Background Colors">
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

      <div className="hsl-sliders-box" aria-label="HSL Color Sliders">
        <label className="hsl-slider-row">
          <span className="hsl-slider-label">H</span>
          <input
            type="range"
            className="hsl-range hsl-range-hue"
            min={0}
            max={359}
            step={1}
            value={hsl.h}
            aria-label="Hue"
            onChange={(event) => handleHslSliderChange('h', Number(event.target.value))}
          />
          <span className="hsl-slider-value">{hsl.h}°</span>
        </label>

        <label className="hsl-slider-row">
          <span className="hsl-slider-label">S</span>
          <input
            type="range"
            className="hsl-range"
            min={0}
            max={100}
            step={1}
            value={hsl.s}
            aria-label="Saturation"
            style={{
              background: `linear-gradient(to right, hsl(${hsl.h}, 0%, ${hsl.l}%), hsl(${hsl.h}, 100%, ${hsl.l}%))`,
            }}
            onChange={(event) => handleHslSliderChange('s', Number(event.target.value))}
          />
          <span className="hsl-slider-value">{hsl.s}%</span>
        </label>

        <label className="hsl-slider-row">
          <span className="hsl-slider-label">L</span>
          <input
            type="range"
            className="hsl-range"
            min={0}
            max={100}
            step={1}
            value={hsl.l}
            aria-label="Lightness"
            style={{
              background: `linear-gradient(to right, #000000, hsl(${hsl.h}, ${hsl.s}%, 50%), #ffffff)`,
            }}
            onChange={(event) => handleHslSliderChange('l', Number(event.target.value))}
          />
          <span className="hsl-slider-value">{hsl.l}%</span>
        </label>
      </div>

      {recentColors.length > 0 && (
        <section className="recent-colors-section" aria-label="Recent Colors">
          <div className="panel-header">
            <span className="field-label">Recent</span>
            <span className="favorite-hint">Right-click = BG</span>
          </div>
          <div className="swatch-grid" role="group" aria-label="Recent Color Swatches">
            {recentColors.map((swatch) => {
              const isSelected = swatch.toLowerCase() === activeColor.toLowerCase();
              const isSecondary = swatch.toLowerCase() === secondaryColor.toLowerCase();
              return (
                <button
                  key={swatch}
                  type="button"
                  className={`swatch-btn ${isSelected ? 'is-active' : ''} ${isSecondary && !isSelected ? 'is-secondary-active' : ''}`.trim()}
                  style={{ backgroundColor: swatch }}
                  aria-label={`Select recent color ${swatch.toUpperCase()}`}
                  aria-pressed={isSelected}
                  title={`${swatch.toUpperCase()} · Left-click: FG · Right-click: BG`}
                  onClick={() => selectDiscreteColor(swatch)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    onSelectSecondaryColor(swatch);
                  }}
                />
              );
            })}
          </div>
        </section>
      )}

      <div className="palette-preset-bar">
        <select
          className="palette-preset-select"
          value={selectedPresetId}
          aria-label="Color Palette Preset"
          title="Switch between curated pixel-art palettes or live Canvas Colors"
          onChange={(event) => setSelectedPresetId(event.target.value)}
        >
          {PALETTE_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
          <option value={CANVAS_COLORS_PRESET_ID}>
            Canvas Colors ({canvasColors.length})
          </option>
        </select>

        {onReplaceColor && (
          <button
            type="button"
            className={`palette-replace-toggle ${isReplaceOpen ? 'is-active' : ''}`}
            aria-expanded={isReplaceOpen}
            title="Replace one color with another across the selection or active layer"
            onClick={handleToggleReplacePanel}
          >
            Replace
          </button>
        )}
      </div>

      {activePresetSwatches.length > 0 ? (
        <div
          className="swatch-grid"
          role="group"
          aria-label={
            selectedPresetId === CANVAS_COLORS_PRESET_ID
              ? 'Canvas Extracted Colors'
              : 'Palette Color Swatches'
          }
        >
          {activePresetSwatches.map((swatch) => {
            const isSelected = swatch.toLowerCase() === activeColor.toLowerCase();
            const isSecondary = swatch.toLowerCase() === secondaryColor.toLowerCase();
            const count =
              selectedPresetId === CANVAS_COLORS_PRESET_ID
                ? canvasColorCountMap.get(swatch.toLowerCase())
                : undefined;
            const tooltip =
              count !== undefined
                ? `${swatch.toUpperCase()} · ${count} px · Right-click: BG`
                : `${swatch.toUpperCase()} · Right-click: BG`;
            return (
              <button
                key={swatch}
                type="button"
                className={`swatch-btn ${isSelected ? 'is-active' : ''} ${isSecondary && !isSelected ? 'is-secondary-active' : ''}`.trim()}
                style={{ backgroundColor: swatch }}
                aria-label={`Select color ${swatch.toUpperCase()}`}
                aria-pressed={isSelected}
                title={tooltip}
                onClick={() => selectDiscreteColor(swatch)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  onSelectSecondaryColor(swatch);
                }}
              />
            );
          })}
        </div>
      ) : (
        <p className="palette-empty-hint">
          Draw pixels on the canvas to extract colors.
        </p>
      )}

      {isReplaceOpen && onReplaceColor && (
        <section className="color-replace-box" aria-label="Color Replace">
          <div className="panel-header">
            <span className="field-label">Replace Color</span>
            <span className="panel-badge">
              {hasSelection ? 'Selection' : 'Layer'}
            </span>
          </div>

          <div className="color-replace-row">
            <div className="replace-color-slot">
              <label
                className="replace-swatch-btn"
                style={{ backgroundColor: replaceFrom }}
                title={`Source color (${replaceFrom.toUpperCase()}) - Click to pick`}
              >
                <input
                  type="color"
                  className="native-color-input"
                  value={replaceFrom}
                  aria-label="Source Color to Replace"
                  onChange={(event) => {
                    const normalized = normalizeHexColor(event.target.value);
                    if (normalized) {
                      setReplaceFrom(normalized);
                    }
                  }}
                />
              </label>
              <div className="replace-slot-meta">
                <span className="replace-slot-hex">{replaceFrom.toUpperCase()}</span>
                <button
                  type="button"
                  className="link-action-btn"
                  title="Set source color to current active color"
                  onClick={() => setReplaceFrom(activeColor)}
                >
                  Use Active
                </button>
              </div>
            </div>

            <button
              type="button"
              className="replace-swap-btn"
              title="Swap From and To colors"
              aria-label="Swap Source and Target Colors"
              onClick={() => {
                setReplaceFrom(replaceTo);
                setReplaceTo(replaceFrom);
              }}
            >
              ⇄
            </button>

            <div className="replace-color-slot">
              <label
                className="replace-swatch-btn"
                style={{ backgroundColor: replaceTo }}
                title={`Target color (${replaceTo.toUpperCase()}) - Click to pick`}
              >
                <input
                  type="color"
                  className="native-color-input"
                  value={replaceTo}
                  aria-label="Replacement Target Color"
                  onChange={(event) => {
                    const normalized = normalizeHexColor(event.target.value);
                    if (normalized) {
                      setReplaceTo(normalized);
                    }
                  }}
                />
              </label>
              <div className="replace-slot-meta">
                <span className="replace-slot-hex">{replaceTo.toUpperCase()}</span>
                <button
                  type="button"
                  className="link-action-btn"
                  title="Set target color to current active color"
                  onClick={() => setReplaceTo(activeColor)}
                >
                  Use Active
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn-secondary replace-apply-btn"
            disabled={
              !canReplaceColor ||
              replaceFrom.toLowerCase() === replaceTo.toLowerCase()
            }
            title={
              hasSelection
                ? `Replace ${replaceFrom.toUpperCase()} with ${replaceTo.toUpperCase()} inside active selection`
                : `Replace ${replaceFrom.toUpperCase()} with ${replaceTo.toUpperCase()} on active layer`
            }
            onClick={() => onReplaceColor(replaceFrom, replaceTo)}
          >
            Replace in {hasSelection ? 'Selection' : 'Active Layer'}
          </button>
        </section>
      )}

      {customSwatches.length > 0 && (
        <>
          <p className="swatch-section-label">Custom Swatches</p>
          <div className="swatch-grid" role="group" aria-label="Custom Color Swatches">
            {customSwatches.map((swatch) => {
              const isSelected = swatch.toLowerCase() === activeColor.toLowerCase();
              const isSecondary = swatch.toLowerCase() === secondaryColor.toLowerCase();
              return (
                <button
                  key={swatch}
                  type="button"
                  className={`swatch-btn ${isSelected ? 'is-active' : ''} ${isSecondary && !isSelected ? 'is-secondary-active' : ''}`.trim()}
                  style={{ backgroundColor: swatch }}
                  aria-label={`Select custom color ${swatch.toUpperCase()}`}
                  aria-pressed={isSelected}
                  title={`${swatch.toUpperCase()} · Right-click: BG`}
                  onClick={() => selectDiscreteColor(swatch)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    onSelectSecondaryColor(swatch);
                  }}
                />
              );
            })}
          </div>
        </>
      )}
    </aside>
  );
}
