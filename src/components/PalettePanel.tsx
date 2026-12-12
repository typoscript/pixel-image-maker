import type { HexColor } from '../types';

export interface PalettePanelProps {
  activeColor: HexColor;
  swatches: readonly HexColor[];
  onSelectColor: (color: HexColor) => void;
  onAddSwatch?: (color: HexColor) => void;
}

/**
 * Color picker and swatch palette panel for selecting active drawing colors.
 */
export function PalettePanel({
  activeColor,
  swatches,
  onSelectColor,
  onAddSwatch,
}: PalettePanelProps) {
  // TODO: Implement hex input, native color picker, and clickable color swatches.
  void activeColor;
  void swatches;
  void onSelectColor;
  void onAddSwatch;

  return (
    <aside aria-label="Color Palette">
      {/* PalettePanel stub */}
    </aside>
  );
}
