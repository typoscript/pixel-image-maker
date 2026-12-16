import { useRef } from 'react';
import type { ChangeEvent } from 'react';
import { normalizeHexColor } from '../../engine/colorUtils';
import type { HexColor } from '../../types';
import { EditPencilIcon } from '../icons';

export interface FavoriteColorsSectionProps {
  favoriteColors: readonly HexColor[];
  activeColor: HexColor;
  lastSavedSlot: number | null;
  isDefaultFavorites: boolean;
  onSelectFavorite: (slotIndex: number) => void;
  onSaveFavorite: (slotIndex: number, nextColor?: HexColor) => void;
  onResetFavorites?: () => void;
}

/**
 * 9-slot keyboard-accessible favorite colors strip (`1`-`9` select, `Shift+1`-`9` or
 * right-click to overwrite, click active slot or pencil badge to open the native picker).
 */
export function FavoriteColorsSection({
  favoriteColors,
  activeColor,
  lastSavedSlot,
  isDefaultFavorites,
  onSelectFavorite,
  onSaveFavorite,
  onResetFavorites,
}: FavoriteColorsSectionProps) {
  const favoritePickerRefs = useRef<Array<HTMLInputElement | null>>([]);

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

  return (
    <section className="favorite-section" aria-label="Favorite Colors">
      <div className="panel-header">
        <span className="field-label">Favorite Colors</span>
        <div className="layers-header-actions">
          <span
            className={`favorite-hint ${lastSavedSlot !== null ? 'is-saved' : ''}`}
          >
            {lastSavedSlot !== null
              ? `Updated #${lastSavedSlot + 1}`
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

      <div
        className="favorite-grid"
        role="group"
        aria-label="Favorite Color Slots 1 to 9"
      >
        {favoriteColors.map((color, index) => {
          const slotNumber = index + 1;
          const isSelected = color.toLowerCase() === activeColor.toLowerCase();
          const isJustSaved = lastSavedSlot === index;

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
                <EditPencilIcon size={11} />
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
  );
}
