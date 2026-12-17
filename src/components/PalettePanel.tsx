import { useEffect, useMemo, useState } from 'react';
import {
  CANVAS_COLORS_PRESET_ID,
  PALETTE_PRESETS,
  PALETTE_PRESET_STORAGE_KEY,
} from '../constants/palettes';
import type { ExtractedColorEntry } from '../engine/paletteTools';
import type { HexColor } from '../types';
import {
  readLocalStorageItem,
  writeLocalStorageItem,
} from '../utils/localStorage';
import { ColorRampSection } from './palette/ColorRampSection';
import { ColorReplaceSection } from './palette/ColorReplaceSection';
import { DualColorSection } from './palette/DualColorSection';
import { FavoriteColorsSection } from './palette/FavoriteColorsSection';
import { HslSlidersSection } from './palette/HslSlidersSection';
import { SwatchGrid } from './palette/SwatchGrid';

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
  onAddSwatches?: (colors: readonly HexColor[]) => void;
  onClearCustomSwatches?: () => void;
  onReplaceColor?: (sourceColor: HexColor, targetColor: HexColor) => void;
}

function loadSavedPresetId(): string {
  const defaultId = PALETTE_PRESETS[0]?.id ?? 'default-32';
  const saved = readLocalStorageItem(PALETTE_PRESET_STORAGE_KEY);
  if (
    saved &&
    (saved === CANVAS_COLORS_PRESET_ID ||
      PALETTE_PRESETS.some((preset) => preset.id === saved))
  ) {
    return saved;
  }
  return defaultId;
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
  onAddSwatches,
  onClearCustomSwatches,
  onReplaceColor,
}: PalettePanelProps) {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(loadSavedPresetId);
  const [isRampOpen, setIsRampOpen] = useState<boolean>(false);
  const [isReplaceOpen, setIsReplaceOpen] = useState<boolean>(false);
  const [replaceFrom, setReplaceFrom] = useState<HexColor>('#000000');
  const [replaceTo, setReplaceTo] = useState<HexColor>(activeColor);

  useEffect(() => {
    writeLocalStorageItem(PALETTE_PRESET_STORAGE_KEY, selectedPresetId);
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

  const selectDiscreteColor = (color: HexColor): void => {
    onSelectColor(color);
    onCommitRecentColor?.(color);
  };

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

      <FavoriteColorsSection
        favoriteColors={favoriteColors}
        activeColor={activeColor}
        lastSavedSlot={lastSavedFavoriteSlot}
        isDefaultFavorites={isDefaultFavorites}
        onSelectFavorite={onSelectFavorite}
        onSaveFavorite={onSaveFavorite}
        onResetFavorites={onResetFavorites}
      />

      <DualColorSection
        activeColor={activeColor}
        secondaryColor={secondaryColor}
        isAlreadySaved={isAlreadySaved}
        onSelectColor={onSelectColor}
        onSelectSecondaryColor={onSelectSecondaryColor}
        onSwapColors={onSwapColors}
        onResetDefaultColors={onResetDefaultColors}
        onCommitRecentColor={onCommitRecentColor}
        onAddSwatch={onAddSwatch}
      />

      <HslSlidersSection
        activeColor={activeColor}
        onSelectColor={onSelectColor}
      />

      {recentColors.length > 0 && (
        <section className="recent-colors-section" aria-label="Recent Colors">
          <div className="panel-header">
            <span className="field-label">Recent</span>
            <span className="favorite-hint">Right-click = BG</span>
          </div>
          <SwatchGrid
            colors={recentColors}
            activeColor={activeColor}
            secondaryColor={secondaryColor}
            ariaLabel="Recent Color Swatches"
            itemLabelPrefix="Select recent color"
            showLeftClickHint
            onSelectPrimary={selectDiscreteColor}
            onSelectSecondary={onSelectSecondaryColor}
          />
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

        <button
          type="button"
          className={`palette-replace-toggle ${isRampOpen ? 'is-active' : ''}`}
          aria-expanded={isRampOpen}
          title="Generate Hue-Shifted Shade Ramps, FG->BG blends, and Color Harmonies"
          onClick={() => setIsRampOpen((prev) => !prev)}
        >
          Ramp
        </button>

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
        <SwatchGrid
          colors={activePresetSwatches}
          activeColor={activeColor}
          secondaryColor={secondaryColor}
          ariaLabel={
            selectedPresetId === CANVAS_COLORS_PRESET_ID
              ? 'Canvas Extracted Colors'
              : 'Palette Color Swatches'
          }
          itemLabelPrefix="Select color"
          colorCounts={
            selectedPresetId === CANVAS_COLORS_PRESET_ID
              ? canvasColorCountMap
              : undefined
          }
          onSelectPrimary={selectDiscreteColor}
          onSelectSecondary={onSelectSecondaryColor}
        />
      ) : (
        <p className="palette-empty-hint">
          Draw pixels on the canvas to extract colors.
        </p>
      )}

      {isRampOpen && (
        <ColorRampSection
          activeColor={activeColor}
          secondaryColor={secondaryColor}
          customSwatches={customSwatches}
          onSelectPrimary={selectDiscreteColor}
          onSelectSecondary={onSelectSecondaryColor}
          onAddSwatches={onAddSwatches}
        />
      )}

      {isReplaceOpen && onReplaceColor && (
        <ColorReplaceSection
          activeColor={activeColor}
          replaceFrom={replaceFrom}
          replaceTo={replaceTo}
          hasSelection={hasSelection}
          canReplaceColor={canReplaceColor}
          onChangeReplaceFrom={setReplaceFrom}
          onChangeReplaceTo={setReplaceTo}
          onSwapReplaceColors={() => {
            setReplaceFrom(replaceTo);
            setReplaceTo(replaceFrom);
          }}
          onApplyReplace={() => onReplaceColor(replaceFrom, replaceTo)}
        />
      )}

      {customSwatches.length > 0 && (
        <>
          <div className="custom-swatches-header">
            <p className="swatch-section-label">Custom Swatches ({customSwatches.length})</p>
            {onClearCustomSwatches && (
              <button
                type="button"
                className="custom-swatches-clear-btn"
                title="Clear all saved custom swatches"
                onClick={onClearCustomSwatches}
              >
                Clear
              </button>
            )}
          </div>
          <SwatchGrid
            colors={customSwatches}
            activeColor={activeColor}
            secondaryColor={secondaryColor}
            ariaLabel="Custom Color Swatches"
            itemLabelPrefix="Select custom color"
            onSelectPrimary={selectDiscreteColor}
            onSelectSecondary={onSelectSecondaryColor}
          />
        </>
      )}
    </aside>
  );
}
