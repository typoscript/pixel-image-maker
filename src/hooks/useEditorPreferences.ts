import { useCallback, useEffect, useState } from 'react';
import {
  EDITOR_THEME_STORAGE_KEY,
  SIDEBAR_COLLAPSED_STORAGE_KEY,
} from '../constants/editor';
import {
  DEFAULT_ANIMATION_FPS,
  clampAnimationFps,
} from '../engine/gifExporter';
import type {
  AnimationDirection,
  EditorTheme,
  LivePreviewScale,
} from '../types';
import {
  readLocalStorageItem,
  writeLocalStorageItem,
} from '../utils/localStorage';

export const LIVE_PREVIEW_SCALES: readonly LivePreviewScale[] = [1, 2, 4, 8];

const COMPACT_VIEWPORT_QUERY = '(max-width: 900px)';

function getInitialCompactViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(COMPACT_VIEWPORT_QUERY).matches;
}

function loadSavedTheme(): EditorTheme {
  const saved = readLocalStorageItem(EDITOR_THEME_STORAGE_KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'dark';
}

function loadSavedSidebarCollapsed(): boolean {
  return readLocalStorageItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true';
}

export interface UseEditorPreferencesResult {
  theme: EditorTheme;
  isCompactViewport: boolean;
  isSidebarCollapsed: boolean;
  isMobileDrawerOpen: boolean;
  previewScale: LivePreviewScale;
  isPreviewTiled: boolean;
  animationFps: number;
  animationDirection: AnimationDirection;
  isAnimationPlaying: boolean;
  toggleTheme: () => void;
  toggleSidebar: () => void;
  openMobileDrawer: () => void;
  closeMobileDrawer: () => void;
  setPreviewScale: (scale: LivePreviewScale) => void;
  previewZoomIn: () => void;
  previewZoomOut: () => void;
  previewZoomReset: () => void;
  togglePreviewTiled: (canvasMaxSide?: number) => void;
  setAnimationFps: (fps: number) => void;
  setAnimationDirection: (direction: AnimationDirection) => void;
  cycleAnimationDirection: () => void;
  toggleAnimationPlaying: () => void;
  stopAnimation: () => void;
}

/**
 * Persists UI preferences (`dark`/`light` editor theme and right inspector sidebar
 * collapsed state) in `localStorage`, tracks compact mobile/tablet drawer state,
 * and synchronizes `data-theme` on `<html>`.
 */
export function useEditorPreferences(): UseEditorPreferencesResult {
  const [theme, setTheme] = useState<EditorTheme>(loadSavedTheme);
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(
    getInitialCompactViewport,
  );
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(
    loadSavedSidebarCollapsed,
  );
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);
  const [previewScale, setPreviewScale] = useState<LivePreviewScale>(2);
  const [isPreviewTiled, setIsPreviewTiled] = useState<boolean>(false);
  const [animationFps, setAnimationFpsState] = useState<number>(DEFAULT_ANIMATION_FPS);
  const [animationDirection, setAnimationDirection] =
    useState<AnimationDirection>('forward');
  const [isAnimationPlaying, setIsAnimationPlaying] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQuery = window.matchMedia(COMPACT_VIEWPORT_QUERY);
    const handleChange = (event: MediaQueryListEvent): void => {
      setIsCompactViewport(event.matches);
      if (!event.matches) {
        setIsMobileDrawerOpen(false);
      }
    };
    setIsCompactViewport(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = theme;
    }
    writeLocalStorageItem(EDITOR_THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    writeLocalStorageItem(
      SIDEBAR_COLLAPSED_STORAGE_KEY,
      String(isSidebarCollapsed),
    );
  }, [isSidebarCollapsed]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const toggleSidebar = useCallback(() => {
    if (isCompactViewport) {
      setIsMobileDrawerOpen((prev) => !prev);
      return;
    }
    setIsSidebarCollapsed((prev) => !prev);
  }, [isCompactViewport]);

  const openMobileDrawer = useCallback(() => {
    setIsMobileDrawerOpen(true);
  }, []);

  const closeMobileDrawer = useCallback(() => {
    setIsMobileDrawerOpen(false);
  }, []);

  useEffect(() => {
    if (!isMobileDrawerOpen || typeof window === 'undefined') {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setIsMobileDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileDrawerOpen]);

  const previewZoomIn = useCallback(() => {
    setPreviewScale((prev) => {
      const idx = LIVE_PREVIEW_SCALES.indexOf(prev);
      return (
        LIVE_PREVIEW_SCALES[Math.min(LIVE_PREVIEW_SCALES.length - 1, idx + 1)] ??
        8
      );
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
        if (
          next &&
          canvasMaxSide !== undefined &&
          canvasMaxSide * 3 * previewScale > 216
        ) {
          setPreviewScale(1);
        }
        return next;
      });
    },
    [previewScale],
  );

  const setAnimationFps = useCallback((fps: number) => {
    setAnimationFpsState(clampAnimationFps(fps));
  }, []);

  const cycleAnimationDirection = useCallback(() => {
    setAnimationDirection((prev) =>
      prev === 'forward' ? 'reverse' : prev === 'reverse' ? 'ping-pong' : 'forward',
    );
  }, []);

  const toggleAnimationPlaying = useCallback(() => {
    setIsAnimationPlaying((prev) => !prev);
  }, []);

  const stopAnimation = useCallback(() => {
    setIsAnimationPlaying(false);
  }, []);

  return {
    theme,
    isCompactViewport,
    isSidebarCollapsed,
    isMobileDrawerOpen,
    previewScale,
    isPreviewTiled,
    animationFps,
    animationDirection,
    isAnimationPlaying,
    toggleTheme,
    toggleSidebar,
    openMobileDrawer,
    closeMobileDrawer,
    setPreviewScale,
    previewZoomIn,
    previewZoomOut,
    previewZoomReset,
    togglePreviewTiled,
    setAnimationFps,
    setAnimationDirection,
    cycleAnimationDirection,
    toggleAnimationPlaying,
    stopAnimation,
  };
}
