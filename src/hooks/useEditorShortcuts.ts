import { useEffect } from 'react';
import type { DrawingTool, TransformAction } from '../types';

export interface UseEditorShortcutsOptions {
  disabled: boolean;
  hasSelection: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onPreviewZoomIn: () => void;
  onPreviewZoomOut: () => void;
  onPreviewZoomReset: () => void;
  onTogglePreviewTiled: () => void;
  onSelectTool: (tool: DrawingTool) => void;
  onSelectAll: () => void;
  onCopy: () => void;
  onCut: () => void;
  onNudgeSelection: (dx: number, dy: number) => void;
  onCommitSelection: () => void;
  onCancelSelection: () => void;
  onDeleteSelection: () => void;
  onApplyAutoOutline: () => void;
  onTransform: (action: TransformAction) => void;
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
  onCycleMajorGrid: () => void;
  onToggleSidebar: () => void;
  onOpenHelp: () => void;
}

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

const TOOL_SHORTCUT_MAP: Readonly<Record<string, DrawingTool>> = {
  b: 'pencil',
  e: 'eraser',
  s: 'shade',
  g: 'fill',
  i: 'eyedropper',
  m: 'select',
  l: 'line',
  r: 'rectangle',
  c: 'ellipse',
};

/**
 * Registers global keyboard shortcuts for undo/redo, canvas-only zoom, selection editing
 * (`Ctrl/Cmd+A`, Arrow nudge, `Enter`/`Esc`/`Delete`), favorite colors (`1`-`9`),
 * tab navigation (`[`, `]`, `Alt+N`), drawing tools (`B/E/G/I/M/L/R/C`), and help (`?`),
 * automatically skipping events when dialogs are open or form fields are focused.
 */
export function useEditorShortcuts({
  disabled,
  hasSelection,
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onPreviewZoomIn,
  onPreviewZoomOut,
  onPreviewZoomReset,
  onTogglePreviewTiled,
  onSelectTool,
  onSelectAll,
  onCopy,
  onCut,
  onNudgeSelection,
  onCommitSelection,
  onCancelSelection,
  onDeleteSelection,
  onApplyAutoOutline,
  onTransform,
  onSwapColors,
  onCycleSymmetryMode,
  onDecreaseBrushSize,
  onIncreaseBrushSize,
  onTogglePixelPerfect,
  onToggleDitherMode,
  onSaveProject,
  onOpenAdjustColor,
  onSelectFavorite,
  onSaveFavorite,
  onPrevDocument,
  onNextDocument,
  onNewDocument,
  onCycleMajorGrid,
  onToggleSidebar,
  onOpenHelp,
}: UseEditorShortcutsOptions): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (disabled || isEditableTarget(event.target)) {
        return;
      }

      const key = event.key.toLowerCase();
      const hasPrimaryModifier = event.ctrlKey || event.metaKey;

      if (hasPrimaryModifier) {
        if (key === 's') {
          event.preventDefault();
          onSaveProject();
          return;
        }
        if ((key === 'u' || event.code === 'KeyU') && !event.shiftKey) {
          event.preventDefault();
          onOpenAdjustColor();
          return;
        }
        if ((key === 'b' || event.code === 'KeyB') && !event.shiftKey) {
          event.preventDefault();
          onToggleSidebar();
          return;
        }
        if (key === 'a') {
          event.preventDefault();
          onSelectAll();
          return;
        }
        if ((key === 'c' || event.code === 'KeyC') && !event.shiftKey) {
          event.preventDefault();
          onCopy();
          return;
        }
        if ((key === 'x' || event.code === 'KeyX') && !event.shiftKey) {
          event.preventDefault();
          onCut();
          return;
        }
        if (key === 'z' && !event.shiftKey) {
          event.preventDefault();
          onUndo();
          return;
        }
        if (key === 'y' || (key === 'z' && event.shiftKey)) {
          event.preventDefault();
          onRedo();
          return;
        }
        if (
          event.key === '+' ||
          event.key === '=' ||
          event.code === 'Equal' ||
          event.code === 'NumpadAdd'
        ) {
          event.preventDefault();
          onZoomIn();
          return;
        }
        if (
          event.key === '-' ||
          event.key === '_' ||
          event.code === 'Minus' ||
          event.code === 'NumpadSubtract'
        ) {
          event.preventDefault();
          onZoomOut();
          return;
        }
        if (
          event.key === '0' ||
          event.code === 'Digit0' ||
          event.code === 'Numpad0'
        ) {
          event.preventDefault();
          onZoomReset();
          return;
        }
        return;
      }

      if (event.altKey) {
        if (!event.shiftKey && (key === 'n' || event.code === 'KeyN')) {
          event.preventDefault();
          onNewDocument();
          return;
        }
        if (!event.shiftKey && (key === 't' || event.code === 'KeyT')) {
          event.preventDefault();
          onTogglePreviewTiled();
          return;
        }
        if (
          event.key === '+' ||
          event.key === '=' ||
          event.code === 'Equal' ||
          event.code === 'NumpadAdd'
        ) {
          event.preventDefault();
          onPreviewZoomIn();
          return;
        }
        if (
          event.key === '-' ||
          event.key === '_' ||
          event.code === 'Minus' ||
          event.code === 'NumpadSubtract'
        ) {
          event.preventDefault();
          onPreviewZoomOut();
          return;
        }
        if (
          event.key === '0' ||
          event.code === 'Digit0' ||
          event.code === 'Numpad0'
        ) {
          event.preventDefault();
          onPreviewZoomReset();
        }
        return;
      }

      // Active selection keyboard actions: Arrow nudge (Shift = 5px), Enter, Escape, Delete/Backspace.
      if (hasSelection) {
        const step = event.shiftKey ? 5 : 1;
        switch (event.key) {
          case 'ArrowUp':
            event.preventDefault();
            onNudgeSelection(0, -step);
            return;
          case 'ArrowDown':
            event.preventDefault();
            onNudgeSelection(0, step);
            return;
          case 'ArrowLeft':
            event.preventDefault();
            onNudgeSelection(-step, 0);
            return;
          case 'ArrowRight':
            event.preventDefault();
            onNudgeSelection(step, 0);
            return;
          case 'Enter':
            event.preventDefault();
            onCommitSelection();
            return;
          case 'Escape':
            event.preventDefault();
            onCancelSelection();
            return;
          case 'Delete':
          case 'Backspace':
            event.preventDefault();
            onDeleteSelection();
            return;
          default:
            break;
        }
      }

      if (event.key === '?' || (event.shiftKey && event.code === 'Slash')) {
        event.preventDefault();
        onOpenHelp();
        return;
      }

      const favoriteSlotIndex = getFavoriteSlotIndexFromEvent(event);
      if (favoriteSlotIndex !== null) {
        event.preventDefault();
        if (event.shiftKey) {
          onSaveFavorite(favoriteSlotIndex);
        } else {
          onSelectFavorite(favoriteSlotIndex);
        }
        return;
      }

      if (event.shiftKey) {
        if (key === 'h' || event.code === 'KeyH') {
          event.preventDefault();
          onTransform('flip-h');
          return;
        }
        if (key === 'v' || event.code === 'KeyV') {
          event.preventDefault();
          onTransform('flip-v');
          return;
        }
        if (key === 'r' || event.code === 'KeyR') {
          event.preventDefault();
          onTransform('rotate-cw');
          return;
        }
        if (key === 'l' || event.code === 'KeyL') {
          event.preventDefault();
          onTransform('rotate-ccw');
          return;
        }
        return;
      }

      if (event.key === '[' || event.code === 'BracketLeft') {
        event.preventDefault();
        onPrevDocument();
        return;
      }

      if (event.key === ']' || event.code === 'BracketRight') {
        event.preventDefault();
        onNextDocument();
        return;
      }

      if (event.key === '\\' || event.code === 'Backslash') {
        event.preventDefault();
        onToggleSidebar();
        return;
      }

      if (event.key === "'" || event.code === 'Quote') {
        event.preventDefault();
        onCycleMajorGrid();
        return;
      }

      if (key === 'o') {
        event.preventDefault();
        onApplyAutoOutline();
        return;
      }

      if (key === 'x' || event.code === 'KeyX') {
        event.preventDefault();
        onSwapColors();
        return;
      }

      if (key === 'y' || event.code === 'KeyY') {
        event.preventDefault();
        onCycleSymmetryMode();
        return;
      }

      if (event.key === ',' || event.code === 'Comma') {
        event.preventDefault();
        onDecreaseBrushSize();
        return;
      }

      if (event.key === '.' || event.code === 'Period') {
        event.preventDefault();
        onIncreaseBrushSize();
        return;
      }

      if (key === 'p' || event.code === 'KeyP') {
        event.preventDefault();
        onTogglePixelPerfect();
        return;
      }

      if (key === 'd' || event.code === 'KeyD') {
        event.preventDefault();
        onToggleDitherMode();
        return;
      }

      const nextTool = TOOL_SHORTCUT_MAP[key];
      if (nextTool) {
        event.preventDefault();
        onSelectTool(nextTool);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    disabled,
    hasSelection,
    onUndo,
    onRedo,
    onZoomIn,
    onZoomOut,
    onZoomReset,
    onPreviewZoomIn,
    onPreviewZoomOut,
    onPreviewZoomReset,
    onTogglePreviewTiled,
    onSelectTool,
    onSelectAll,
    onCopy,
    onCut,
    onNudgeSelection,
    onCommitSelection,
    onCancelSelection,
    onDeleteSelection,
    onApplyAutoOutline,
    onTransform,
    onSwapColors,
    onCycleSymmetryMode,
    onDecreaseBrushSize,
    onIncreaseBrushSize,
    onTogglePixelPerfect,
    onToggleDitherMode,
    onSaveProject,
    onOpenAdjustColor,
    onSelectFavorite,
    onSaveFavorite,
    onPrevDocument,
    onNextDocument,
    onNewDocument,
    onCycleMajorGrid,
    onToggleSidebar,
    onOpenHelp,
  ]);
}
