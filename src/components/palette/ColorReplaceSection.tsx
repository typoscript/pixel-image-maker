import { normalizeHexColor } from '../../engine/colorUtils';
import type { HexColor } from '../../types';

export interface ColorReplaceSectionProps {
  activeColor: HexColor;
  replaceFrom: HexColor;
  replaceTo: HexColor;
  hasSelection: boolean;
  canReplaceColor: boolean;
  onChangeReplaceFrom: (color: HexColor) => void;
  onChangeReplaceTo: (color: HexColor) => void;
  onSwapReplaceColors: () => void;
  onApplyReplace: () => void;
}

/**
 * Collapsible exact-color replacement utility scoped to either the active
 * selection or active layer.
 */
export function ColorReplaceSection({
  activeColor,
  replaceFrom,
  replaceTo,
  hasSelection,
  canReplaceColor,
  onChangeReplaceFrom,
  onChangeReplaceTo,
  onSwapReplaceColors,
  onApplyReplace,
}: ColorReplaceSectionProps) {
  return (
    <section className="color-replace-box" aria-label="Color Replace">
      <div className="panel-header">
        <span className="field-label">Replace Color</span>
        <span className="panel-badge">{hasSelection ? 'Selection' : 'Layer'}</span>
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
                  onChangeReplaceFrom(normalized);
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
              onClick={() => onChangeReplaceFrom(activeColor)}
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
          onClick={onSwapReplaceColors}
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
                  onChangeReplaceTo(normalized);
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
              onClick={() => onChangeReplaceTo(activeColor)}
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
        onClick={onApplyReplace}
      >
        Replace in {hasSelection ? 'Selection' : 'Active Layer'}
      </button>
    </section>
  );
}
