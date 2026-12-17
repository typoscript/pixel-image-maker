import { useEffect, useMemo, useRef, useState } from 'react';
import {
  COLOR_RAMP_STEP_OPTIONS,
  generateBlendRamp,
  generateColorHarmony,
  generateShadeRamp,
} from '../../engine/colorRamp';
import type {
  ColorHarmonyMode,
  ColorRampSteps,
  RampBlendSpace,
} from '../../engine/colorRamp';
import type { HexColor } from '../../types';

type RampTabMode = 'shade' | 'blend' | 'harmony';

const HARMONY_OPTIONS: readonly { id: ColorHarmonyMode; label: string; title: string }[] = [
  { id: 'complementary', label: 'Comp', title: 'Complementary (+180°)' },
  { id: 'analogous', label: 'Analog', title: 'Analogous (-30° / +30°)' },
  { id: 'triadic', label: 'Triad', title: 'Triadic (+120° / +240°)' },
  { id: 'split-complementary', label: 'Split', title: 'Split-Complementary (+150° / +210°)' },
  { id: 'tetradic', label: 'Tetrad', title: 'Tetradic Square (+90° / +180° / +270°)' },
];

export interface ColorRampSectionProps {
  activeColor: HexColor;
  secondaryColor: HexColor;
  customSwatches: readonly HexColor[];
  onSelectPrimary: (color: HexColor) => void;
  onSelectSecondary: (color: HexColor) => void;
  onAddSwatches?: (colors: readonly HexColor[]) => void;
}

/**
 * Collapsible Pixel-Art Color Ramp & Color Harmony generator inside `PalettePanel`.
 * Generates hue-shifted shadow/highlight ramps, FG-to-BG blend ramps, and color-wheel
 * harmonies while staying anchored during swatch picks so artists can shade effortlessly.
 */
export function ColorRampSection({
  activeColor,
  secondaryColor,
  customSwatches,
  onSelectPrimary,
  onSelectSecondary,
  onAddSwatches,
}: ColorRampSectionProps) {
  const [tabMode, setTabMode] = useState<RampTabMode>('shade');
  const [steps, setSteps] = useState<ColorRampSteps>(5);
  const [hueShift, setHueShift] = useState<boolean>(true);
  const [blendSpace, setBlendSpace] = useState<RampBlendSpace>('hsl');
  const [harmonyMode, setHarmonyMode] = useState<ColorHarmonyMode>('analogous');
  const [isPinned, setIsPinned] = useState<boolean>(false);
  const [anchorFg, setAnchorFg] = useState<HexColor>(activeColor);
  const [anchorBg, setAnchorBg] = useState<HexColor>(secondaryColor);
  const [justSavedCount, setJustSavedCount] = useState<number | null>(null);
  const savedTimerRef = useRef<number | null>(null);

  const generatedEntries = useMemo(() => {
    if (tabMode === 'shade') {
      const ramp = generateShadeRamp(anchorFg, { steps, hueShift });
      const mid = Math.floor(steps / 2);
      return ramp.map((color, index) => ({
        color,
        isBase: index === mid,
        label:
          index === mid
            ? 'Base'
            : index < mid
              ? `Shadow ${mid - index}`
              : `Highlight ${index - mid}`,
      }));
    }

    if (tabMode === 'blend') {
      const ramp = generateBlendRamp(anchorFg, anchorBg, steps, blendSpace);
      return ramp.map((color, index) => ({
        color,
        isBase: index === 0 || index === ramp.length - 1,
        label:
          index === 0
            ? 'FG Start'
            : index === ramp.length - 1
              ? 'BG End'
              : `Step ${index + 1}/${steps}`,
      }));
    }

    return generateColorHarmony(anchorFg, harmonyMode).map((entry) => ({
      color: entry.color,
      isBase: entry.label === 'Base',
      label: entry.label,
    }));
  }, [tabMode, anchorFg, anchorBg, steps, hueShift, blendSpace, harmonyMode]);

  const generatedColors = useMemo(
    () => generatedEntries.map((entry) => entry.color),
    [generatedEntries],
  );

  // Auto-sync anchor colors when the user picks an external color outside the active ramp
  // (unless explicitly pinned), keeping the ramp stable while clicking swatches inside it.
  useEffect(() => {
    if (isPinned) {
      return;
    }
    const activeLower = activeColor.toLowerCase();
    const inCurrentRamp = generatedColors.some(
      (color) => color.toLowerCase() === activeLower,
    );
    if (!inCurrentRamp) {
      setAnchorFg(activeColor);
    }
  }, [activeColor, isPinned, generatedColors]);

  useEffect(() => {
    if (isPinned) {
      return;
    }
    const bgLower = secondaryColor.toLowerCase();
    const inCurrentRamp = generatedColors.some(
      (color) => color.toLowerCase() === bgLower,
    );
    if (!inCurrentRamp) {
      setAnchorBg(secondaryColor);
    }
  }, [secondaryColor, isPinned, generatedColors]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const unsavedColors = useMemo(() => {
    const savedSet = new Set(customSwatches.map((color) => color.toLowerCase()));
    const seen = new Set<string>();
    const result: HexColor[] = [];
    for (const color of generatedColors) {
      const lower = color.toLowerCase();
      if (!savedSet.has(lower) && !seen.has(lower)) {
        seen.add(lower);
        result.push(color);
      }
    }
    return result;
  }, [generatedColors, customSwatches]);

  const handleSyncToCurrent = (): void => {
    setAnchorFg(activeColor);
    setAnchorBg(secondaryColor);
  };

  const handleSaveToCustom = (): void => {
    if (!onAddSwatches || unsavedColors.length === 0) {
      return;
    }
    const count = unsavedColors.length;
    onAddSwatches(unsavedColors);
    setJustSavedCount(count);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setJustSavedCount(null);
      savedTimerRef.current = null;
    }, 1800);
  };

  const isAnchorOutOfSync =
    anchorFg.toLowerCase() !== activeColor.toLowerCase() ||
    (tabMode === 'blend' && anchorBg.toLowerCase() !== secondaryColor.toLowerCase());

  return (
    <section className="color-ramp-box" aria-label="Color Ramp and Harmony Generator">
      <div className="color-ramp-header">
        <div className="color-ramp-tabs" role="tablist" aria-label="Color Generator Mode">
          <button
            type="button"
            role="tab"
            aria-selected={tabMode === 'shade'}
            className={`color-ramp-tab ${tabMode === 'shade' ? 'is-active' : ''}`}
            onClick={() => setTabMode('shade')}
          >
            Shade
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tabMode === 'blend'}
            className={`color-ramp-tab ${tabMode === 'blend' ? 'is-active' : ''}`}
            onClick={() => setTabMode('blend')}
          >
            FG→BG
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tabMode === 'harmony'}
            className={`color-ramp-tab ${tabMode === 'harmony' ? 'is-active' : ''}`}
            onClick={() => setTabMode('harmony')}
          >
            Harmony
          </button>
        </div>

        <div className="color-ramp-pin-group">
          {isAnchorOutOfSync && (
            <button
              type="button"
              className="color-ramp-mini-btn"
              title="Re-center ramp on current FG/BG colors"
              onClick={handleSyncToCurrent}
            >
              Sync
            </button>
          )}
          <button
            type="button"
            className={`color-ramp-mini-btn ${isPinned ? 'is-active' : ''}`}
            aria-pressed={isPinned}
            title={
              isPinned
                ? 'Ramp Pinned - Click to auto-update when picking new colors'
                : 'Pin Ramp - Lock current ramp while sampling other colors'
            }
            onClick={() => setIsPinned((prev) => !prev)}
          >
            {isPinned ? 'Pinned' : 'Pin'}
          </button>
        </div>
      </div>

      {tabMode !== 'harmony' ? (
        <div className="color-ramp-controls">
          <div className="color-ramp-steps" role="group" aria-label="Ramp Steps">
            {COLOR_RAMP_STEP_OPTIONS.map((count) => (
              <button
                key={count}
                type="button"
                className={`color-ramp-chip ${steps === count ? 'is-active' : ''}`}
                aria-pressed={steps === count}
                onClick={() => setSteps(count)}
              >
                {count}
              </button>
            ))}
          </div>

          {tabMode === 'shade' ? (
            <button
              type="button"
              className={`color-ramp-chip ${hueShift ? 'is-active' : ''}`}
              aria-pressed={hueShift}
              title="Hue Shift - Warms highlights toward yellow and cools shadows toward indigo"
              onClick={() => setHueShift((prev) => !prev)}
            >
              Hue Shift
            </button>
          ) : (
            <button
              type="button"
              className={`color-ramp-chip ${blendSpace === 'hsl' ? 'is-active' : ''}`}
              aria-pressed={blendSpace === 'hsl'}
              title={
                blendSpace === 'hsl'
                  ? 'HSL Shortest-Arc Blend (vivid midtones) - Click for Linear RGB'
                  : 'Linear RGB Blend - Click for HSL Shortest-Arc'
              }
              onClick={() =>
                setBlendSpace((prev) => (prev === 'hsl' ? 'rgb' : 'hsl'))
              }
            >
              {blendSpace === 'hsl' ? 'HSL Arc' : 'RGB'}
            </button>
          )}
        </div>
      ) : (
        <div className="color-ramp-harmony-bar" role="group" aria-label="Color Harmony Scheme">
          {HARMONY_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`color-ramp-chip ${harmonyMode === option.id ? 'is-active' : ''}`}
              aria-pressed={harmonyMode === option.id}
              title={option.title}
              onClick={() => setHarmonyMode(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}

      <div
        className="color-ramp-strip"
        role="listbox"
        aria-label={
          tabMode === 'shade'
            ? 'Generated Shade Ramp'
            : tabMode === 'blend'
              ? 'Generated FG to BG Ramp'
              : 'Generated Color Harmony'
        }
      >
        {generatedEntries.map((entry, idx) => {
          const isPrimary =
            entry.color.toLowerCase() === activeColor.toLowerCase();
          const isSecondary =
            entry.color.toLowerCase() === secondaryColor.toLowerCase();
          return (
            <button
              key={`${entry.color}-${idx}`}
              type="button"
              role="option"
              aria-selected={isPrimary}
              className={`color-ramp-swatch ${isPrimary ? 'is-active' : ''} ${
                isSecondary ? 'is-secondary-active' : ''
              }`.trim()}
              style={{ backgroundColor: entry.color }}
              title={`${entry.label}: ${entry.color.toUpperCase()} (Left-click: FG · Right-click: BG)`}
              aria-label={`Select ${entry.label} ${entry.color.toUpperCase()}`}
              onClick={() => onSelectPrimary(entry.color)}
              onContextMenu={(event) => {
                event.preventDefault();
                onSelectSecondary(entry.color);
              }}
            >
              {entry.isBase && <span className="color-ramp-base-dot" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      {onAddSwatches && (
        <button
          type="button"
          className="btn-secondary color-ramp-save-btn"
          disabled={unsavedColors.length === 0 && justSavedCount === null}
          onClick={handleSaveToCustom}
        >
          {justSavedCount !== null
            ? `Saved ${justSavedCount} Swatch${justSavedCount === 1 ? '' : 'es'}!`
            : unsavedColors.length === 0
              ? 'All Colors Saved in Custom'
              : `+ Save ${unsavedColors.length} to Custom Swatches`}
        </button>
      )}
    </section>
  );
}
