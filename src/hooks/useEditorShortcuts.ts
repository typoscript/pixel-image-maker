import { useEffect, useRef } from 'react';
import type { DrawingTool, TransformAction } from '../types';

export interface UseEditorShortcutsOptions {
  disabled: boolean;
  hasSelection: boolean;
  hasCustomBrush: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onPreviewZoomIn: () => void;
  onPreviewZoomOut: () => void;
  onPreviewZoomReset: () => void;
  onTogglePreviewTiled: () => void;
  onToggleOnionSkin: () => void;
  onToggleAnimationPlaying: () => void;
  onSelectTool: (tool: DrawingTool) => void;
  onSelectAll: () => void;
  onInvertSelection: () => void;
  onCaptureBrushFromSelection: () => void;
  onClearCustomBrush: () => void;
  onCopy: () => void;
  onCut: () => void;
  onNudgeSelection: (dx: number, dy: number) => void;
  onCommitSelection: () => void;
  onCancelSelection: () => void;
  onDeleteSelection: () => void;
  onCropToSelection: () => void;
  onApplyAutoOutline: () => void;
  onTransform: (action: TransformAction) => void;
  onOpenFreeTransform: () => void;
  onSwapColors: () => void;
  onCycleSymmetryMode: () => void;
  onDecreaseBrushSize: () => void;
  onIncreaseBrushSize: () => void;
  onTogglePixelPerfect: () => void;
  onToggleDitherMode: () => void;
  onSaveProject: () => void;
  onOpenAdjustColor: () => void;
  onSelectFavorite: (slotIndex: number) => void;
  onSaveFavorite: (slotIndex: number) => void;
  onPrevDocument: () => void;
  onNextDocument: () => void;
  onNewDocument: () => void;
  onDuplicateDocument: () => void;
  onCycleMajorGrid: () => void;
  onToggleSidebar: () => void;
  onOpenHelp: () => void;
}

const TOOL_SHORTCUT_MAP: Readonly<Record<string, DrawingTool>> = {
  b: 'pencil',
  e: 'eraser',
  s: 'shade',
  g: 'fill',
  f: 'gradient',
  i: 'eyedropper',
  m: 'select',
  l: 'line',
  r: 'rectangle',
  c: 'ellipse',
};

function isEditableElement(element: EventTarget | null): boolean {
  if (!(element instanceof HTMLElement)) {
    return false;
  }
  const tagName = element.tagName.toLowerCase();
  return (
    tagName === 'input' ||
    tagName === 'textarea' ||
    tagName === 'select' ||
    element.isContentEditable
  );
}

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    isEditableElement(target) ||
    (typeof document !== 'undefined' && isEditableElement(document.activeElement))
  );
}

function getFavoriteSlotIndexFromEvent(event: KeyboardEvent): number | null {
  const codeMatch = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
  if (codeMatch?.[1]) {
    return Number(codeMatch[1]) - 1;
  }
  if (/^[1-9]$/.test(event.key)) {
    return Number(event.key) - 1;
  }
  return null;
}

function classifyZoomKey(event: KeyboardEvent): 'in' | 'out' | 'reset' | null {
  if (
    event.key === '+' ||
    event.key === '=' ||
    event.code === 'Equal' ||
    event.code === 'NumpadAdd'
  ) {
    return 'in';
  }
  if (
    event.key === '-' ||
    event.key === '_' ||
    event.code === 'Minus' ||
    event.code === 'NumpadSubtract'
  ) {
    return 'out';
  }
  if (
    event.key === '0' ||
    event.code === 'Digit0' ||
    event.code === 'Numpad0'
  ) {
    return 'reset';
  }
  return null;
}

function handlePrimaryModifierShortcut(
  event: KeyboardEvent,
  key: string,
  options: UseEditorShortcutsOptions,
): void {
  if (key === 's') {
    event.preventDefault();
    options.onSaveProject();
    return;
  }
  if ((key === 'u' || event.code === 'KeyU') && !event.shiftKey) {
    event.preventDefault();
    options.onOpenAdjustColor();
    return;
  }
  if ((key === 'b' || event.code === 'KeyB') && !event.shiftKey) {
    event.preventDefault();
    options.onToggleSidebar();
    return;
  }
  if (key === 'a') {
    event.preventDefault();
    options.onSelectAll();
    return;
  }
  if ((key === 'i' || event.code === 'KeyI') && event.shiftKey) {
    if (options.hasSelection) {
      event.preventDefault();
      options.onInvertSelection();
    }
    return;
  }
  if ((key === 'c' || event.code === 'KeyC') && !event.shiftKey) {
    event.preventDefault();
    options.onCopy();
    return;
  }
  if ((key === 'x' || event.code === 'KeyX') && !event.shiftKey) {
    event.preventDefault();
    options.onCut();
    return;
  }
  if (key === 'z' && !event.shiftKey) {
    event.preventDefault();
    options.onUndo();
    return;
  }
  if (key === 'y' || (key === 'z' && event.shiftKey)) {
    event.preventDefault();
    options.onRedo();
    return;
  }

  const zoomAction = classifyZoomKey(event);
  if (zoomAction === 'in') {
    event.preventDefault();
    options.onZoomIn();
  } else if (zoomAction === 'out') {
    event.preventDefault();
    options.onZoomOut();
  } else if (zoomAction === 'reset') {
    event.preventDefault();
    options.onZoomReset();
  }
}

function handleAltModifierShortcut(
  event: KeyboardEvent,
  key: string,
  options: UseEditorShortcutsOptions,
): void {
  if (!event.shiftKey && (key === 'n' || event.code === 'KeyN')) {
    event.preventDefault();
    options.onNewDocument();
    return;
  }
  if (!event.shiftKey && (key === 'd' || event.code === 'KeyD')) {
    event.preventDefault();
    options.onDuplicateDocument();
    return;
  }
  if (!event.shiftKey && (key === 't' || event.code === 'KeyT')) {
    event.preventDefault();
    options.onTogglePreviewTiled();
    return;
  }
  if (!event.shiftKey && (key === 'o' || event.code === 'KeyO')) {
    event.preventDefault();
    options.onToggleOnionSkin();
    return;
  }
  if (!event.shiftKey && (key === 'p' || event.code === 'KeyP')) {
    event.preventDefault();
    options.onToggleAnimationPlaying();
    return;
  }
  if (!event.shiftKey && (key === 'b' || event.code === 'KeyB')) {
    if (options.hasSelection) {
      event.preventDefault();
      options.onCaptureBrushFromSelection();
    }
    return;
  }

  const zoomAction = classifyZoomKey(event);
  if (zoomAction === 'in') {
    event.preventDefault();
    options.onPreviewZoomIn();
  } else if (zoomAction === 'out') {
    event.preventDefault();
    options.onPreviewZoomOut();
  } else if (zoomAction === 'reset') {
    event.preventDefault();
    options.onPreviewZoomReset();
  }
}

function handleSelectionShortcut(
  event: KeyboardEvent,
  options: UseEditorShortcutsOptions,
): boolean {
  const step = event.shiftKey ? 5 : 1;
  switch (event.key) {
    case 'ArrowUp':
      event.preventDefault();
      options.onNudgeSelection(0, -step);
      return true;
    case 'ArrowDown':
      event.preventDefault();
      options.onNudgeSelection(0, step);
      return true;
    case 'ArrowLeft':
      event.preventDefault();
      options.onNudgeSelection(-step, 0);
      return true;
    case 'ArrowRight':
      event.preventDefault();
      options.onNudgeSelection(step, 0);
      return true;
    case 'Enter':
      event.preventDefault();
      options.onCommitSelection();
      return true;
    case 'Escape':
      event.preventDefault();
      options.onCancelSelection();
      return true;
    case 'Delete':
    case 'Backspace':
      event.preventDefault();
      options.onDeleteSelection();
      return true;
    default:
      return false;
  }
}

function handleShiftShortcut(
  event: KeyboardEvent,
  key: string,
  options: UseEditorShortcutsOptions,
): void {
  if (key === 'h' || event.code === 'KeyH') {
    event.preventDefault();
    options.onTransform('flip-h');
  } else if (key === 'v' || event.code === 'KeyV') {
    event.preventDefault();
    options.onTransform('flip-v');
  } else if (key === 'r' || event.code === 'KeyR') {
    event.preventDefault();
    options.onTransform('rotate-cw');
  } else if (key === 'l' || event.code === 'KeyL') {
    event.preventDefault();
    options.onTransform('rotate-ccw');
  } else if (key === 'k' || event.code === 'KeyK') {
    if (options.hasSelection) {
      event.preventDefault();
      options.onCropToSelection();
    }
  } else if (key === 't' || event.code === 'KeyT') {
    event.preventDefault();
    options.onOpenFreeTransform();
  }
}

function handleUnmodifiedShortcut(
  event: KeyboardEvent,
  key: string,
  options: UseEditorShortcutsOptions,
): void {
  if (event.key === '[' || event.code === 'BracketLeft') {
    event.preventDefault();
    options.onPrevDocument();
    return;
  }
  if (event.key === ']' || event.code === 'BracketRight') {
    event.preventDefault();
    options.onNextDocument();
    return;
  }
  if (event.key === '\\' || event.code === 'Backslash') {
    event.preventDefault();
    options.onToggleSidebar();
    return;
  }
  if (event.key === "'" || event.code === 'Quote') {
    event.preventDefault();
    options.onCycleMajorGrid();
    return;
  }
  if (key === 'o') {
    event.preventDefault();
    options.onApplyAutoOutline();
    return;
  }
  if (key === 'x' || event.code === 'KeyX') {
    event.preventDefault();
    options.onSwapColors();
    return;
  }
  if (key === 'y' || event.code === 'KeyY') {
    event.preventDefault();
    options.onCycleSymmetryMode();
    return;
  }
  if (event.key === ',' || event.code === 'Comma') {
    event.preventDefault();
    options.onDecreaseBrushSize();
    return;
  }
  if (event.key === '.' || event.code === 'Period') {
    event.preventDefault();
    options.onIncreaseBrushSize();
    return;
  }
  if (key === 'p' || event.code === 'KeyP') {
    event.preventDefault();
    options.onTogglePixelPerfect();
    return;
  }
  if (key === 'd' || event.code === 'KeyD') {
    event.preventDefault();
    options.onToggleDitherMode();
    return;
  }

  const nextTool = TOOL_SHORTCUT_MAP[key];
  if (nextTool) {
    event.preventDefault();
    options.onSelectTool(nextTool);
  }
}

/**
 * Registers global keyboard shortcuts once on mount and dispatches against the latest
 * callbacks via a ref so re-renders never churn `window` keydown listeners.
 * Automatically skips events when dialogs are open or form fields are focused.
 */
export function useEditorShortcuts(options: UseEditorShortcutsOptions): void {
  const optionsRef = useRef<UseEditorShortcutsOptions>(options);

  useEffect(() => {
    optionsRef.current = options;
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      const current = optionsRef.current;
      if (current.disabled || isEditableTarget(event.target)) {
        return;
      }

      const key = event.key.toLowerCase();

      if (event.ctrlKey || event.metaKey) {
        handlePrimaryModifierShortcut(event, key, current);
        return;
      }

      if (event.altKey) {
        handleAltModifierShortcut(event, key, current);
        return;
      }

      if (current.hasSelection && handleSelectionShortcut(event, current)) {
        return;
      }

      if (event.key === 'Escape' && current.hasCustomBrush) {
        event.preventDefault();
        current.onClearCustomBrush();
        return;
      }

      if (event.key === '?' || (event.shiftKey && event.code === 'Slash')) {
        event.preventDefault();
        current.onOpenHelp();
        return;
      }

      const favoriteSlotIndex = getFavoriteSlotIndexFromEvent(event);
      if (favoriteSlotIndex !== null) {
        event.preventDefault();
        if (event.shiftKey) {
          current.onSaveFavorite(favoriteSlotIndex);
        } else {
          current.onSelectFavorite(favoriteSlotIndex);
        }
        return;
      }

      if (event.shiftKey) {
        handleShiftShortcut(event, key, current);
        return;
      }

      handleUnmodifiedShortcut(event, key, current);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
