import { useEffect } from 'react';
import type { DrawingTool } from '../types';

export interface UseEditorShortcutsOptions {
  disabled: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onSelectTool: (tool: DrawingTool) => void;
  onSelectFavorite: (slotIndex: number) => void;
  onSaveFavorite: (slotIndex: number) => void;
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
  g: 'fill',
  i: 'eyedropper',
  l: 'line',
  r: 'rectangle',
  c: 'ellipse',
};

/**
 * Registers global keyboard shortcuts for undo/redo, canvas-only zoom (`Ctrl/Cmd + +/-/0`),
 * favorite colors (`1`-`9` and `Shift+1`-`9`), and drawing tools (`B/E/G/I/L/R/C`),
 * automatically skipping events when modals are open or form fields are focused.
 */
export function useEditorShortcuts({
  disabled,
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onSelectTool,
  onSelectFavorite,
  onSaveFavorite,
}: UseEditorShortcutsOptions): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (disabled || isEditableTarget(event.target)) {
        return;
      }

      const key = event.key.toLowerCase();
      const hasPrimaryModifier = event.ctrlKey || event.metaKey;

      if (hasPrimaryModifier) {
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
    onUndo,
    onRedo,
    onZoomIn,
    onZoomOut,
    onZoomReset,
    onSelectTool,
    onSelectFavorite,
    onSaveFavorite,
  ]);
}
