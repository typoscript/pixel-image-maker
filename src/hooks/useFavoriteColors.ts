import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_FAVORITE_COLORS,
  FAVORITE_COLORS_STORAGE_KEY,
} from '../constants/editor';
import { isValidHexColor } from '../engine/colorUtils';
import type { HexColor } from '../types';
import {
  readLocalStorageJson,
  writeLocalStorageJson,
} from '../utils/localStorage';

const LEGACY_DEFAULT_FAVORITE_COLORS: readonly HexColor[] = [
  '#000000',
  '#ffffff',
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#3b82f6',
  '#a855f7',
  '#ec4899',
];

function areColorListsEqual(
  a: readonly HexColor[],
  b: readonly HexColor[],
): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i]?.toLowerCase() !== b[i]?.toLowerCase()) {
      return false;
    }
  }
  return true;
}

function loadFavoriteColors(): HexColor[] {
  const fallback = [...DEFAULT_FAVORITE_COLORS];
  return readLocalStorageJson<HexColor[]>(
    FAVORITE_COLORS_STORAGE_KEY,
    fallback,
    (parsed) => {
      if (!Array.isArray(parsed)) {
        return null;
      }
      const loaded = DEFAULT_FAVORITE_COLORS.map((defaultColor, index) => {
        const candidate: unknown = parsed[index];
        if (typeof candidate === 'string' && isValidHexColor(candidate)) {
          return candidate.trim().toLowerCase() as HexColor;
        }
        return defaultColor;
      });
      // Migrate untouched legacy defaults to the Rainbow + Black/White palette.
      if (areColorListsEqual(loaded, LEGACY_DEFAULT_FAVORITE_COLORS)) {
        return fallback;
      }
      return loaded;
    },
  );
}

export interface UseFavoriteColorsResult {
  favoriteColors: readonly HexColor[];
  lastSavedSlot: number | null;
  isDefaultFavorites: boolean;
  selectFavorite: (slotIndex: number) => void;
  saveFavorite: (slotIndex: number, nextColor?: HexColor) => void;
  resetFavorites: () => void;
}

/**
 * Manages the 9 keyboard-accessible favorite color slots with automatic
 * `localStorage` persistence, default reset, and temporary visual save feedback.
 */
export function useFavoriteColors(
  activeColor: HexColor,
  onSelectColor: (color: HexColor) => void,
): UseFavoriteColorsResult {
  const [favoriteColors, setFavoriteColors] =
    useState<HexColor[]>(loadFavoriteColors);
  const [lastSavedSlot, setLastSavedSlot] = useState<number | null>(null);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    writeLocalStorageJson(FAVORITE_COLORS_STORAGE_KEY, favoriteColors);
  }, [favoriteColors]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const isDefaultFavorites = useMemo(
    () => areColorListsEqual(favoriteColors, DEFAULT_FAVORITE_COLORS),
    [favoriteColors],
  );

  const selectFavorite = useCallback(
    (slotIndex: number) => {
      const color = favoriteColors[slotIndex];
      if (color) {
        onSelectColor(color);
      }
    },
    [favoriteColors, onSelectColor],
  );

  const saveFavorite = useCallback(
    (slotIndex: number, nextColor?: HexColor) => {
      if (slotIndex < 0 || slotIndex >= DEFAULT_FAVORITE_COLORS.length) {
        return;
      }

      const normalized = (nextColor ?? activeColor).toLowerCase() as HexColor;
      setFavoriteColors((prev) =>
        prev.map((color, index) => (index === slotIndex ? normalized : color)),
      );
      if (nextColor) {
        onSelectColor(normalized);
      }

      setLastSavedSlot(slotIndex);
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
      savedTimerRef.current = window.setTimeout(() => {
        setLastSavedSlot(null);
        savedTimerRef.current = null;
      }, 1600);
    },
    [activeColor, onSelectColor],
  );

  const resetFavorites = useCallback(() => {
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = null;
    }
    setLastSavedSlot(null);
    setFavoriteColors([...DEFAULT_FAVORITE_COLORS]);
  }, []);

  return {
    favoriteColors,
    lastSavedSlot,
    isDefaultFavorites,
    selectFavorite,
    saveFavorite,
    resetFavorites,
  };
}
