import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_FAVORITE_COLORS,
  FAVORITE_COLORS_STORAGE_KEY,
} from '../constants/editor';
import { isValidHexColor } from '../engine/colorUtils';
import type { HexColor } from '../types';

function loadFavoriteColors(): HexColor[] {
  const fallback = [...DEFAULT_FAVORITE_COLORS];
  if (typeof window === 'undefined') {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(FAVORITE_COLORS_STORAGE_KEY);
    if (!raw) {
      return fallback;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return fallback;
    }

    return DEFAULT_FAVORITE_COLORS.map((defaultColor, index) => {
      const candidate: unknown = parsed[index];
      if (typeof candidate === 'string' && isValidHexColor(candidate)) {
        return candidate.trim().toLowerCase() as HexColor;
      }
      return defaultColor;
    });
  } catch {
    return fallback;
  }
}

function persistFavoriteColors(colors: readonly HexColor[]): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(FAVORITE_COLORS_STORAGE_KEY, JSON.stringify(colors));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export interface UseFavoriteColorsResult {
  favoriteColors: readonly HexColor[];
  lastSavedSlot: number | null;
  selectFavorite: (slotIndex: number) => void;
  saveFavorite: (slotIndex: number, nextColor?: HexColor) => void;
}

/**
 * Manages the 9 keyboard-accessible favorite color slots with automatic
 * `localStorage` persistence and temporary visual save feedback.
 */
export function useFavoriteColors(
  activeColor: HexColor,
  onSelectColor: (color: HexColor) => void,
): UseFavoriteColorsResult {
  const [favoriteColors, setFavoriteColors] = useState<HexColor[]>(loadFavoriteColors);
  const [lastSavedSlot, setLastSavedSlot] = useState<number | null>(null);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    persistFavoriteColors(favoriteColors);
  }, [favoriteColors]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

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

  return {
    favoriteColors,
    lastSavedSlot,
    selectFavorite,
    saveFavorite,
  };
}
