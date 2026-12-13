import { useCallback, useEffect, useState } from 'react';
import {
  EDITOR_THEME_STORAGE_KEY,
  SIDEBAR_COLLAPSED_STORAGE_KEY,
} from '../constants/editor';
import type { EditorTheme, LivePreviewScale } from '../types';

export const LIVE_PREVIEW_SCALES: readonly LivePreviewScale[] = [1, 2, 4];

function loadSavedTheme(): EditorTheme {
  if (typeof window === 'undefined') {
    return 'dark';
  }
  try {
    const saved = window.localStorage.getItem(EDITOR_THEME_STORAGE_KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'dark';
  } catch {
    return 'dark';
  }
}

function loadSavedSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export interface UseEditorPreferencesResult {
  theme: EditorTheme;
  isSidebarCollapsed: boolean;
  previewScale: LivePreviewScale;
  isPreviewTiled: boolean;
  toggleTheme: () => void;
  toggleSidebar: () => void;
  setPreviewScale: (scale: LivePreviewScale) => void;
  previewZoomIn: () => void;
  previewZoomOut: () => void;
  previewZoomReset: () => void;
  togglePreviewTiled: (canvasMaxSide?: number) => void;
}

/**
 * Persists UI preferences (`dark`/`light` editor theme and right inspector sidebar
 * collapsed state) in `localStorage` and synchronizes `data-theme` on `<html>`.
 */
export function useEditorPreferences(): UseEditorPreferencesResult {
  const [theme, setTheme] = useState<EditorTheme>(loadSavedTheme);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(
    loadSavedSidebarCollapsed,
  );
  const [previewScale, setPreviewScale] = useState<LivePreviewScale>(2);
  const [isPreviewTiled, setIsPreviewTiled] = useState<boolean>(false);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = theme;
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(EDITOR_THEME_STORAGE_KEY, theme);
      } catch {
        // Ignore storage quota or private-mode restrictions.
      }
    }
  }, [theme]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          SIDEBAR_COLLAPSED_STORAGE_KEY,
          String(isSidebarCollapsed),
        );
      } catch {
        // Ignore storage quota or private-mode restrictions.
      }
    }
  }, [isSidebarCollapsed]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const toggleSidebar = useCallback(() => {
    setIsSidebarCollapsed((prev) => !prev);
  }, []);

  const previewZoomIn = useCallback(() => {
    setPreviewScale((prev) => {
      const idx = LIVE_PREVIEW_SCALES.indexOf(prev);
      return LIVE_PREVIEW_SCALES[Math.min(LIVE_PREVIEW_SCALES.length - 1, idx + 1)] ?? 4;
    });
  }, []);

  const previewZoomOut = useCallback(() => {
    setPreviewScale((prev) => {
      const idx = LIVE_PREVIEW_SCALES.indexOf(prev);
      return LIVE_PREVIEW_SCALES[Math.max(0, idx - 1)] ?? 1;
    });
  }, []);

  const previewZoomReset = useCallback(() => {
    setPreviewScale(1);
  }, []);

  const togglePreviewTiled = useCallback(
    (canvasMaxSide?: number) => {
      setIsPreviewTiled((prev) => {
        const next = !prev;
        if (next && canvasMaxSide !== undefined && canvasMaxSide * 3 * previewScale > 216) {
          setPreviewScale(1);
        }
        return next;
      });
    },
    [previewScale],
  );

  return {
    theme,
    isSidebarCollapsed,
    previewScale,
    isPreviewTiled,
    toggleTheme,
    toggleSidebar,
    setPreviewScale,
    previewZoomIn,
    previewZoomOut,
    previewZoomReset,
    togglePreviewTiled,
  };
}
