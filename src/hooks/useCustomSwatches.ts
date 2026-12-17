import { useCallback, useEffect, useState } from 'react';
import { CUSTOM_SWATCHES_STORAGE_KEY } from '../constants/editor';
import { isValidHexColor } from '../engine/colorUtils';
import type { HexColor } from '../types';
import {
  readLocalStorageJson,
  writeLocalStorageJson,
} from '../utils/localStorage';

function loadCustomSwatches(): HexColor[] {
  return readLocalStorageJson<HexColor[]>(
    CUSTOM_SWATCHES_STORAGE_KEY,
    [],
    (parsed) => {
      if (!Array.isArray(parsed)) {
        return null;
      }
      const unique = new Set<HexColor>();
      for (const item of parsed) {
        if (typeof item === 'string' && isValidHexColor(item)) {
          unique.add(item.trim().toLowerCase() as HexColor);
        }
      }
      return [...unique];
    },
  );
}

export interface UseCustomSwatchesResult {
  customSwatches: readonly HexColor[];
  addCustomSwatch: (color: HexColor) => void;
  addCustomSwatches: (colors: readonly HexColor[]) => void;
  clearCustomSwatches: () => void;
}

/**
 * Manages user-saved custom color swatches with automatic `localStorage` persistence.
 */
export function useCustomSwatches(): UseCustomSwatchesResult {
  const [customSwatches, setCustomSwatches] =
    useState<HexColor[]>(loadCustomSwatches);

  useEffect(() => {
    writeLocalStorageJson(CUSTOM_SWATCHES_STORAGE_KEY, customSwatches);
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

  const addCustomSwatches = useCallback((colors: readonly HexColor[]) => {
    setCustomSwatches((prev) => {
      const existing = new Set(prev);
      const next = [...prev];
      let changed = false;
      for (const color of colors) {
        if (!isValidHexColor(color)) {
          continue;
        }
        const normalized = color.trim().toLowerCase() as HexColor;
        if (!existing.has(normalized)) {
          existing.add(normalized);
          next.push(normalized);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const clearCustomSwatches = useCallback(() => {
    setCustomSwatches([]);
  }, []);

  return {
    customSwatches,
    addCustomSwatch,
    addCustomSwatches,
    clearCustomSwatches,
  };
}
