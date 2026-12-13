import { useCallback, useEffect, useState } from 'react';
import {
  EDITOR_THEME_STORAGE_KEY,
  SIDEBAR_COLLAPSED_STORAGE_KEY,
} from '../constants/editor';
import type { EditorTheme } from '../types';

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
  toggleTheme: () => void;
  toggleSidebar: () => void;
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

  return {
    theme,
    isSidebarCollapsed,
    toggleTheme,
    toggleSidebar,
  };
}
