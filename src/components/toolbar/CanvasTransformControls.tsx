import { normalizeHexColor } from '../../engine/colorUtils';
import type {
  HexColor,
  OutlineConnectivity,
  SymmetryMode,
  TransformAction,
} from '../../types';
import {
  AutoOutlineIcon,
  ChevronDownIcon,
  CropIcon,
  FlipHorizontalIcon,
  FlipVerticalIcon,
  FreeTransformIcon,
  HslIcon,
  MirrorIcon,
  RotateCcwIcon,
  RotateCwIcon,
} from '../icons';

const SYMMETRY_LABELS: Record<SymmetryMode, string> = {
  none: 'Off',
  horizontal: 'H',
  vertical: 'V',
  both: '4-Way',
};

const SYMMETRY_DESCRIPTIONS: Record<SymmetryMode, string> = {
  none: 'Off',
  horizontal: 'Horizontal (Left/Right)',
  vertical: 'Vertical (Top/Bottom)',
  both: '4-Way Quadrant',
};

export interface CanvasTransformControlsProps {
  symmetryMode: SymmetryMode;
  outlineColor: HexColor;
  outlineConnectivity: OutlineConnectivity;
  canApplyAutoOutline: boolean;
  canTransform: boolean;
  canAdjustColor: boolean;
  hasSelection: boolean;
  onCycleSymmetryMode: () => void;
  onTransform: (action: TransformAction) => void;
  onOpenFreeTransform: () => void;
  onCropToSelection: () => void;
  onOpenAdjustColor: () => void;
  onChangeOutlineColor: (color: HexColor) => void;
  onApplyAutoOutline: () => void;
  onToggleOutlineConnectivity: () => void;
}

/**
 * Right-hand utility groups of `ToolOptionsBar`: Mirror Symmetry toggle,
 * Flip/Rotate transforms, HSL color adjustment trigger, and Auto Outline controls.
 */
export function CanvasTransformControls({
  symmetryMode,
  outlineColor,
  outlineConnectivity,
  canApplyAutoOutline,
  canTransform,
  canAdjustColor,
  hasSelection,
  onCycleSymmetryMode,
  onTransform,
  onOpenFreeTransform,
  onCropToSelection,
  onOpenAdjustColor,
  onChangeOutlineColor,
  onApplyAutoOutline,
  onToggleOutlineConnectivity,
}: CanvasTransformControlsProps) {
  const scopeLabel = hasSelection ? 'Selection' : 'Active Layer';

  return (
    <div className="tool-options-right">
      <div className="toolbar-group" role="group" aria-label="Mirror Symmetry">
        <button
          type="button"
          className={`toolbar-btn ${symmetryMode !== 'none' ? 'is-active' : ''}`}
          aria-pressed={symmetryMode !== 'none'}
          title={`Mirror Symmetry: ${SYMMETRY_DESCRIPTIONS[symmetryMode]} - Click or press Y to cycle (Off -> H -> V -> 4-Way)`}
          onClick={onCycleSymmetryMode}
        >
          <MirrorIcon />
          <span>Mirror: {SYMMETRY_LABELS[symmetryMode]}</span>
          <kbd className="toolbar-kbd">Y</kbd>
        </button>
      </div>

      <div className="toolbar-group" role="group" aria-label="Transform">
        <button
          type="button"
          className="toolbar-btn toolbar-icon-btn"
          disabled={!canTransform}
          title={`Flip ${scopeLabel} Horizontally (Shift+H)`}
          aria-label="Flip Horizontal"
          onClick={() => onTransform('flip-h')}
        >
          <FlipHorizontalIcon />
        </button>
        <button
          type="button"
          className="toolbar-btn toolbar-icon-btn"
          disabled={!canTransform}
          title={`Flip ${scopeLabel} Vertically (Shift+V)`}
          aria-label="Flip Vertical"
          onClick={() => onTransform('flip-v')}
        >
          <FlipVerticalIcon />
        </button>
        <button
          type="button"
          className="toolbar-btn toolbar-icon-btn"
          disabled={!canTransform}
          title={`Rotate ${scopeLabel} 90° Counter-Clockwise (Shift+L)`}
          aria-label="Rotate 90 Degrees Counter-Clockwise"
          onClick={() => onTransform('rotate-ccw')}
        >
          <RotateCcwIcon />
        </button>
        <button
          type="button"
          className="toolbar-btn toolbar-icon-btn"
          disabled={!canTransform}
          title={`Rotate ${scopeLabel} 90° Clockwise (Shift+R)`}
          aria-label="Rotate 90 Degrees Clockwise"
          onClick={() => onTransform('rotate-cw')}
        >
          <RotateCwIcon />
        </button>
        <button
          type="button"
          className="toolbar-btn"
          disabled={!canTransform}
          title={`Scale & Arbitrary-Angle Rotate (RotSprite) for ${scopeLabel} (Shift+T)`}
          aria-label="Free Transform Scale and Rotate"
          onClick={onOpenFreeTransform}
        >
          <FreeTransformIcon />
          <span>Transform</span>
        </button>
        <button
          type="button"
          className="toolbar-btn"
          disabled={!hasSelection}
          title={
            hasSelection
              ? 'Crop entire canvas to the active selection bounds (Shift+K)'
              : 'Make a selection first to Crop canvas to Selection (Shift+K)'
          }
          aria-label="Crop to Selection"
          onClick={onCropToSelection}
        >
          <CropIcon />
          <span>Crop</span>
        </button>
      </div>

      <div className="toolbar-group" role="group" aria-label="Color Adjustment">
        <button
          type="button"
          className="toolbar-btn"
          disabled={!canAdjustColor}
          title={`Adjust Hue / Saturation / Lightness for ${scopeLabel} (Ctrl/Cmd+U)`}
          onClick={onOpenAdjustColor}
        >
          <HslIcon />
          <span>HSL</span>
        </button>
      </div>

      <div className="toolbar-group" role="group" aria-label="Auto Outline">
        <button
          type="button"
          className="toolbar-btn"
          disabled={!canApplyAutoOutline}
          title={`Add 1px Auto Outline in ${outlineColor.toUpperCase()} around selection or active layer (O)`}
          onClick={onApplyAutoOutline}
        >
          <AutoOutlineIcon />
          <span>Auto Outline</span>
          <kbd className="toolbar-kbd">O</kbd>
        </button>

        <label
          className={`toolbar-color-btn ${!canApplyAutoOutline ? 'is-disabled' : ''}`.trim()}
          title={`Outline Color (${outlineColor.toUpperCase()}) - Click to change`}
        >
          <span
            className="toolbar-color-swatch"
            style={{ backgroundColor: outlineColor }}
            aria-hidden="true"
          />
          <ChevronDownIcon className="toolbar-color-caret" />
          <input
            type="color"
            className="native-color-input"
            value={outlineColor}
            disabled={!canApplyAutoOutline}
            aria-label="Auto Outline Color"
            onChange={(event) => {
              const normalized = normalizeHexColor(event.target.value);
              if (normalized) {
                onChangeOutlineColor(normalized);
              }
            }}
          />
        </label>

        <button
          type="button"
          className="toolbar-btn toolbar-toggle-pill"
          disabled={!canApplyAutoOutline}
          title={
            outlineConnectivity === '4-way'
              ? 'Outline mode: 4-Way (crisp cardinal edges) - Click to switch to 8-Way'
              : 'Outline mode: 8-Way (includes diagonal corners) - Click to switch to 4-Way'
          }
          aria-label={`Toggle auto outline connectivity, currently ${outlineConnectivity}`}
          onClick={onToggleOutlineConnectivity}
        >
          {outlineConnectivity === '4-way' ? '4-Way' : '8-Way'}
        </button>
      </div>
    </div>
  );
}
