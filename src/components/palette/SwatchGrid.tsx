import type { HexColor } from '../../types';

export interface SwatchGridProps {
  colors: readonly HexColor[];
  activeColor: HexColor;
  secondaryColor: HexColor;
  ariaLabel: string;
  itemLabelPrefix: string;
  colorCounts?: ReadonlyMap<string, number>;
  showLeftClickHint?: boolean;
  onSelectPrimary: (color: HexColor) => void;
  onSelectSecondary: (color: HexColor) => void;
}

/**
 * Reusable color swatch grid supporting left-click foreground selection,
 * right-click background selection, active/secondary rings, and optional pixel counts.
 */
export function SwatchGrid({
  colors,
  activeColor,
  secondaryColor,
  ariaLabel,
  itemLabelPrefix,
  colorCounts,
  showLeftClickHint = false,
  onSelectPrimary,
  onSelectSecondary,
}: SwatchGridProps) {
  const activeLower = activeColor.toLowerCase();
  const secondaryLower = secondaryColor.toLowerCase();

  return (
    <div className="swatch-grid" role="group" aria-label={ariaLabel}>
      {colors.map((swatch) => {
        const swatchLower = swatch.toLowerCase();
        const isSelected = swatchLower === activeLower;
        const isSecondary = swatchLower === secondaryLower;
        const count = colorCounts?.get(swatchLower);
        const upperHex = swatch.toUpperCase();
        const tooltip =
          count !== undefined
            ? `${upperHex} · ${count} px · Right-click: BG`
            : showLeftClickHint
              ? `${upperHex} · Left-click: FG · Right-click: BG`
              : `${upperHex} · Right-click: BG`;

        return (
          <button
            key={swatch}
            type="button"
            className={`swatch-btn ${isSelected ? 'is-active' : ''} ${isSecondary && !isSelected ? 'is-secondary-active' : ''}`.trim()}
            style={{ backgroundColor: swatch }}
            aria-label={`${itemLabelPrefix} ${upperHex}`}
            aria-pressed={isSelected}
            title={tooltip}
            onClick={() => onSelectPrimary(swatch)}
            onContextMenu={(event) => {
              event.preventDefault();
              onSelectSecondary(swatch);
            }}
          />
        );
      })}
    </div>
  );
}
