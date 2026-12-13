import { useCallback, useEffect, useState } from 'react';
import { CUSTOM_SWATCHES_STORAGE_KEY } from '../constants/editor';
import { isValidHexColor } from '../engine/colorUtils';
import type { HexColor } from '../types';

function loadCustomSwatches(): HexColor[] {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(CUSTOM_SWATCHES_STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    const unique = new Set<HexColor>();
    for (const item of parsed) {
      if (typeof item === 'string' && isValidHexColor(item)) {
        unique.add(item.trim().toLowerCase() as HexColor);
      }
    }
    return [...unique];
  } catch {
    return [];
  }
}

function persistCustomSwatches(swatches: readonly HexColor[]): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(
      CUSTOM_SWATCHES_STORAGE_KEY,
      JSON.stringify(swatches),
    );
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export interface UseCustomSwatchesResult {
  customSwatches: readonly HexColor[];
  addCustomSwatch: (color: HexColor) => void;
}

/**
 * Manages user-saved custom color swatches with automatic `localStorage` persistence.
 */
export function useCustomSwatches(): UseCustomSwatchesResult {
  const [customSwatches, setCustomSwatches] =
    useState<HexColor[]>(loadCustomSwatches);

  useEffect(() => {
    persistCustomSwatches(customSwatches);
  }, [customSwatches]);

  const addCustomSwatch = useCallback((color: HexColor) => {
    setCustomSwatches((prev) => {
      const normalized = color.toLowerCase() as HexColor;
      if (prev.includes(normalized)) {
        return prev;
      }
      return [...prev, normalized];
    });
  }, []);

  return {
    customSwatches,
    addCustomSwatch,
  };
}
