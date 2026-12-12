import type { GridDimensions } from '../types';

export interface SizeSelectorProps {
  dimensions: GridDimensions;
  onChangeDimensions: (dimensions: GridDimensions) => void;
}

/**
 * Controls for selecting preset or custom grid dimensions (`8x8` up to `100x100`).
 */
export function SizeSelector({ dimensions, onChangeDimensions }: SizeSelectorProps) {
  // TODO: Implement preset buttons and custom width/height inputs with validation.
  void dimensions;
  void onChangeDimensions;

  return (
    <section aria-label="Canvas Size Selector">
      {/* SizeSelector stub */}
    </section>
  );
}
