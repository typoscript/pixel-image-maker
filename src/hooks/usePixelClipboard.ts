import { useCallback, useEffect, useRef, useState } from 'react';
import {
  copySelectionToClipboard,
  createPastedSelection,
  cutSelectionToClipboard,
  decodeImageFileToClipboardData,
  exportClipboardToPngBlob,
} from '../engine/clipboard';
import { commitSelectionToBuffer } from '../engine/selection';
import type { PixelBuffer, PixelClipboardData, PixelSelection } from '../types';

export interface UsePixelClipboardOptions {
  disabled: boolean;
  activeLayerBuffer: PixelBuffer;
  isActiveLayerVisible: boolean;
  selection: PixelSelection | null;
  onCommitActiveLayerBuffer: (nextBuffer: PixelBuffer) => void;
  onChangeSelection: (nextSelection: PixelSelection | null) => void;
  onActivateSelectTool: () => void;
  onNotify?: (kind: 'info' | 'error', text: string) => void;
}

export interface UsePixelClipboardResult {
  clipboard: PixelClipboardData | null;
  hasClipboard: boolean;
  copySelection: () => void;
  cutSelection: () => void;
  pasteClipboard: () => void;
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

function areByteArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Manages lossless in-app pixel Copy / Cut / Paste across layers and tabs,
 * plus best-effort OS clipboard PNG sync and external image paste (`Ctrl/Cmd+V`).
 */
export function usePixelClipboard({
  disabled,
  activeLayerBuffer,
  isActiveLayerVisible,
  selection,
  onCommitActiveLayerBuffer,
  onChangeSelection,
  onActivateSelectTool,
  onNotify,
}: UsePixelClipboardOptions): UsePixelClipboardResult {
  const [clipboard, setClipboard] = useState<PixelClipboardData | null>(null);
  const lastCopiedPngBytesRef = useRef<Uint8Array | null>(null);
  const clipboardWritePendingRef = useRef<boolean>(false);

  // Latest-value refs so async external image pastes always target current state.
  const latestBufferRef = useRef<PixelBuffer>(activeLayerBuffer);
  const latestVisibleRef = useRef<boolean>(isActiveLayerVisible);
  const latestSelectionRef = useRef<PixelSelection | null>(selection);
  const latestClipboardRef = useRef<PixelClipboardData | null>(clipboard);

  latestBufferRef.current = activeLayerBuffer;
  latestVisibleRef.current = isActiveLayerVisible;
  latestSelectionRef.current = selection;
  latestClipboardRef.current = clipboard;

  const syncSystemClipboardPng = useCallback((entry: PixelClipboardData) => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.clipboard ||
      typeof navigator.clipboard.write !== 'function' ||
      typeof ClipboardItem === 'undefined'
    ) {
      return;
    }

    clipboardWritePendingRef.current = true;
    void exportClipboardToPngBlob(entry)
      .then(async (blob) => {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        lastCopiedPngBytesRef.current = bytes;
        await navigator.clipboard.write([
          new ClipboardItem({
            'image/png': blob,
          }),
        ]);
      })
      .catch(() => {
        // Ignore clipboard permission denials; lossless in-app clipboard still works.
      })
      .finally(() => {
        clipboardWritePendingRef.current = false;
      });
  }, []);

  const pasteClipboardEntry = useCallback(
    (entry: PixelClipboardData, sourceLabel?: string) => {
      if (!latestVisibleRef.current) {
        onNotify?.('error', 'Unhide the active layer before pasting.');
        return;
      }

      const currentBuffer = latestBufferRef.current;
      const currentSelection = latestSelectionRef.current;
      let targetBaseBuffer = currentBuffer;

      if (currentSelection && currentSelection.floatingPixels !== null) {
        const committed = commitSelectionToBuffer(currentBuffer, currentSelection);
        if (committed.changed) {
          onCommitActiveLayerBuffer(committed.buffer);
          targetBaseBuffer = committed.buffer;
        }
      }

      const pastedSelection = createPastedSelection(targetBaseBuffer, entry);
      onActivateSelectTool();
      onChangeSelection(pastedSelection);
      onNotify?.(
        'info',
        sourceLabel ?? `Pasted ${entry.width}x${entry.height} px`,
      );
    },
    [onCommitActiveLayerBuffer, onActivateSelectTool, onChangeSelection, onNotify],
  );

  const copySelection = useCallback(() => {
    if (!isActiveLayerVisible) {
      onNotify?.('error', 'Unhide the active layer before copying.');
      return;
    }

    const copied = copySelectionToClipboard(activeLayerBuffer, selection);
    if (!copied) {
      onNotify?.('info', 'Nothing opaque to copy');
      return;
    }

    setClipboard(copied);
    syncSystemClipboardPng(copied);
    onNotify?.('info', `Copied ${copied.width}x${copied.height} px`);
  }, [
    isActiveLayerVisible,
    activeLayerBuffer,
    selection,
    syncSystemClipboardPng,
    onNotify,
  ]);

  const cutSelection = useCallback(() => {
    if (!isActiveLayerVisible) {
      onNotify?.('error', 'Unhide the active layer before cutting.');
      return;
    }

    const result = cutSelectionToClipboard(activeLayerBuffer, selection);
    if (!result.clipboard) {
      onNotify?.('info', 'Nothing opaque to cut');
      return;
    }

    setClipboard(result.clipboard);
    syncSystemClipboardPng(result.clipboard);
    onChangeSelection(null);
    if (result.changed) {
      onCommitActiveLayerBuffer(result.buffer);
    }
    onNotify?.('info', `Cut ${result.clipboard.width}x${result.clipboard.height} px`);
  }, [
    isActiveLayerVisible,
    activeLayerBuffer,
    selection,
    syncSystemClipboardPng,
    onChangeSelection,
    onCommitActiveLayerBuffer,
    onNotify,
  ]);

  const pasteClipboard = useCallback(() => {
    const current = latestClipboardRef.current;
    if (!current) {
      onNotify?.('info', 'Clipboard is empty');
      return;
    }
    pasteClipboardEntry(current);
  }, [pasteClipboardEntry, onNotify]);

  // Intercept native `paste` events (`Ctrl/Cmd+V`) so both in-app lossless clipboard
  // and external OS clipboard images work seamlessly without permission prompts.
  useEffect(() => {
    const handleWindowPaste = (event: ClipboardEvent): void => {
      if (disabled || isEditableTarget(event.target)) {
        return;
      }

      const items = event.clipboardData?.items;
      let imageFile: File | null = null;
      if (items) {
        for (let i = 0; i < items.length; i += 1) {
          const item = items[i];
          if (item && item.kind === 'file' && item.type.startsWith('image/')) {
            imageFile = item.getAsFile();
            if (imageFile) {
              break;
            }
          }
        }
      }

      const internalEntry = latestClipboardRef.current;

      if (!imageFile || clipboardWritePendingRef.current) {
        if (!internalEntry) {
          return;
        }
        event.preventDefault();
        pasteClipboardEntry(internalEntry);
        return;
      }

      event.preventDefault();
      const targetBounds = {
        width: latestBufferRef.current.width,
        height: latestBufferRef.current.height,
      };

      void imageFile
        .arrayBuffer()
        .then(async (arrayBuffer) => {
          const pastedBytes = new Uint8Array(arrayBuffer);
          const lastBytes = lastCopiedPngBytesRef.current;
          const currentInternal = latestClipboardRef.current;

          if (currentInternal && lastBytes && areByteArraysEqual(pastedBytes, lastBytes)) {
            pasteClipboardEntry(currentInternal);
            return;
          }

          const decoded = await decodeImageFileToClipboardData(imageFile, targetBounds);
          if (!decoded) {
            onNotify?.('error', 'Pasted image is empty or could not be decoded.');
            return;
          }

          lastCopiedPngBytesRef.current = null;
          setClipboard(decoded);
          pasteClipboardEntry(
            decoded,
            `Pasted image (${decoded.width}x${decoded.height} px)`,
          );
        })
        .catch(() => {
          const fallbackInternal = latestClipboardRef.current;
          if (fallbackInternal) {
            pasteClipboardEntry(fallbackInternal);
          } else {
            onNotify?.('error', 'Could not paste image from clipboard.');
          }
        });
    };

    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [disabled, pasteClipboardEntry, onNotify]);

  return {
    clipboard,
    hasClipboard: clipboard !== null,
    copySelection,
    cutSelection,
    pasteClipboard,
  };
}
