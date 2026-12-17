import { useCallback } from 'react';
import { createCustomBrushFromSelection } from '../engine/customBrush';
import { updateActiveLayerBuffer } from '../engine/layers';
import { applyAutoOutline } from '../engine/outline';
import { replaceColorInBuffer } from '../engine/paletteTools';
import { clampGridSize } from '../engine/pixelBuffer';
import type { CropRect } from '../engine/pixelBuffer';
import {
  commitSelectionToBuffer,
  createFullCanvasSelection,
  deleteSelectionFromBuffer,
  getSelectionBounds,
  getTranslatedSelectionPoints,
  invertSelection,
  liftSelectionPixels,
  translateSelection,
} from '../engine/selection';
import {
  transformPixelBuffer,
  transformSelection,
  wrapOffsetPixelBuffer,
} from '../engine/transform';
import type {
  CanvasDocument,
  CustomStampBrush,
  GridPoint,
  HexColor,
  Layer,
  LayerStack,
  OutlineConnectivity,
  PixelBuffer,
  PixelSelection,
  TransformAction,
} from '../types';

export interface UseSelectionAndEditActionsOptions {
  documents: readonly CanvasDocument[];
  activeDocumentId: string;
  activeStack: LayerStack;
  activeLayer: Layer;
  selection: PixelSelection | null;
  outlineColor: HexColor;
  outlineConnectivity: OutlineConnectivity;
  setSelection: (next: PixelSelection | null) => void;
  setCustomBrush: (brush: CustomStampBrush | null) => void;
  commitActiveLayerBuffer: (nextBuffer: PixelBuffer) => void;
  cropCanvasToRect: (rect: CropRect, committedActiveBuffer?: PixelBuffer) => void;
  activateSelectTool: () => void;
  activatePencilTool: () => void;
  showNotice: (kind: 'info' | 'error', text: string) => void;
}

export interface UseSelectionAndEditActionsResult {
  commitActiveSelection: (target?: PixelSelection | null) => void;
  flushSelectionIfPresent: () => void;
  clearSelection: () => void;
  prepareDocumentsForSave: () => readonly CanvasDocument[];
  deleteSelection: () => void;
  nudgeSelection: (dx: number, dy: number) => void;
  selectAll: () => void;
  invertSelectionAction: () => void;
  captureBrushFromSelectionAction: () => void;
  cropToSelectionAction: () => void;
  applyAutoOutlineAction: () => void;
  transformAction: (action: TransformAction) => void;
  wrapOffsetAction: (deltaX: number, deltaY: number) => void;
  replaceColorAction: (sourceColor: HexColor, targetColor: HexColor) => void;
}

const TRANSFORM_LABELS: Record<TransformAction, string> = {
  'flip-h': 'Flipped horizontally',
  'flip-v': 'Flipped vertically',
  'rotate-cw': 'Rotated 90° CW',
  'rotate-ccw': 'Rotated 90° CCW',
};

/**
 * Encapsulates selection commit/nudge/delete lifecycle and scoped pixel edit actions
 * (Auto Outline, Flip/Rotate Transform, Color Replace, and synchronous pre-save flush).
 */
export function useSelectionAndEditActions({
  documents,
  activeDocumentId,
  activeStack,
  activeLayer,
  selection,
  outlineColor,
  outlineConnectivity,
  setSelection,
  setCustomBrush,
  commitActiveLayerBuffer,
  cropCanvasToRect,
  activateSelectTool,
  activatePencilTool,
  showNotice,
}: UseSelectionAndEditActionsOptions): UseSelectionAndEditActionsResult {
  const clearSelection = useCallback(() => {
    setSelection(null);
  }, [setSelection]);

  const commitActiveSelection = useCallback(
    (target: PixelSelection | null = selection) => {
      if (!target) {
        return;
      }
      const committed = commitSelectionToBuffer(activeLayer.buffer, target);
      setSelection(null);
      if (committed.changed) {
        commitActiveLayerBuffer(committed.buffer);
      }
    },
    [selection, activeLayer.buffer, setSelection, commitActiveLayerBuffer],
  );

  const flushSelectionIfPresent = useCallback(() => {
    if (selection) {
      commitActiveSelection(selection);
    }
  }, [selection, commitActiveSelection]);

  const prepareDocumentsForSave = useCallback((): readonly CanvasDocument[] => {
    if (!selection) {
      return documents;
    }
    const committed = commitSelectionToBuffer(activeLayer.buffer, selection);
    setSelection(null);
    if (!committed.changed) {
      return documents;
    }
    commitActiveLayerBuffer(committed.buffer);
    const updatedStack = updateActiveLayerBuffer(activeStack, committed.buffer);
    return documents.map((doc) =>
      doc.id === activeDocumentId
        ? {
            ...doc,
            history: {
              ...doc.history,
              present: updatedStack,
            },
          }
        : doc,
    );
  }, [
    selection,
    documents,
    activeLayer.buffer,
    setSelection,
    commitActiveLayerBuffer,
    activeStack,
    activeDocumentId,
  ]);

  const deleteSelection = useCallback(() => {
    if (!selection || !activeLayer.visible) {
      return;
    }
    const deleted = deleteSelectionFromBuffer(activeLayer.buffer, selection);
    setSelection(null);
    if (deleted.changed) {
      commitActiveLayerBuffer(deleted.buffer);
    }
  }, [selection, activeLayer.visible, activeLayer.buffer, setSelection, commitActiveLayerBuffer]);

  const nudgeSelection = useCallback(
    (dx: number, dy: number) => {
      if (!selection || !activeLayer.visible) {
        return;
      }
      const lifted = liftSelectionPixels(activeLayer.buffer, selection, false);
      setSelection(translateSelection(lifted, dx, dy));
    },
    [selection, activeLayer.visible, activeLayer.buffer, setSelection],
  );

  const selectAll = useCallback(() => {
    if (!activeLayer.visible) {
      return;
    }
    if (selection?.floatingPixels) {
      commitActiveSelection(selection);
    }
    activateSelectTool();
    setSelection(
      createFullCanvasSelection({
        width: activeStack.width,
        height: activeStack.height,
      }),
    );
  }, [
    activeLayer.visible,
    selection,
    commitActiveSelection,
    activateSelectTool,
    setSelection,
    activeStack.width,
    activeStack.height,
  ]);

  const invertSelectionAction = useCallback(() => {
    if (!selection || !activeLayer.visible) {
      return;
    }
    if (selection.floatingPixels !== null) {
      const committed = commitSelectionToBuffer(activeLayer.buffer, selection);
      if (committed.changed) {
        commitActiveLayerBuffer(committed.buffer);
      }
    }
    const inverted = invertSelection(selection, {
      width: activeStack.width,
      height: activeStack.height,
    });
    setSelection(inverted);
    showNotice(
      'info',
      inverted
        ? `Inverted selection (${inverted.basePoints.length} px)`
        : 'Selection cleared (canvas was fully selected)',
    );
  }, [
    selection,
    activeLayer.visible,
    activeLayer.buffer,
    activeStack.width,
    activeStack.height,
    commitActiveLayerBuffer,
    setSelection,
    showNotice,
  ]);

  const captureBrushFromSelectionAction = useCallback(() => {
    if (!selection) {
      return;
    }
    const brush = createCustomBrushFromSelection(activeLayer.buffer, selection);
    if (!brush) {
      showNotice('error', 'Selection has no opaque pixels to capture as a brush.');
      return;
    }
    if (selection.floatingPixels !== null) {
      commitActiveSelection(selection);
    } else {
      setSelection(null);
    }
    setCustomBrush(brush);
    activatePencilTool();
    showNotice(
      'info',
      `Captured ${brush.width}x${brush.height} custom stamp brush (Esc to clear)`,
    );
  }, [
    selection,
    activeLayer.buffer,
    commitActiveSelection,
    setSelection,
    setCustomBrush,
    activatePencilTool,
    showNotice,
  ]);

  const cropToSelectionAction = useCallback(() => {
    if (!selection) {
      return;
    }

    const bounds = getSelectionBounds(selection, activeStack);
    if (!bounds) {
      showNotice('error', 'Selection lies outside the canvas bounds.');
      return;
    }

    const committedBuffer =
      selection.floatingPixels !== null
        ? commitSelectionToBuffer(activeLayer.buffer, selection).buffer
        : undefined;

    const finalWidth = clampGridSize(bounds.width);
    const finalHeight = clampGridSize(bounds.height);
    const wasPadded = finalWidth !== bounds.width || finalHeight !== bounds.height;

    setSelection(null);
    cropCanvasToRect(bounds, committedBuffer);
    showNotice(
      'info',
      wasPadded
        ? `Cropped canvas to ${finalWidth}x${finalHeight} (min 8x8 from ${bounds.width}x${bounds.height})`
        : `Cropped canvas to ${finalWidth}x${finalHeight}`,
    );
  }, [
    selection,
    activeStack,
    activeLayer.buffer,
    setSelection,
    cropCanvasToRect,
    showNotice,
  ]);

  const applyAutoOutlineAction = useCallback(() => {
    if (!activeLayer.visible) {
      return;
    }
    if (activeLayer.alphaLock) {
      showNotice(
        'error',
        'Disable Alpha Lock on this layer before applying Auto Outline.',
      );
      return;
    }

    let targetBuffer = activeLayer.buffer;
    let maskPoints: GridPoint[] | null = null;
    let hadFloatingSelection = false;

    if (selection) {
      maskPoints = getTranslatedSelectionPoints(selection);
      if (selection.floatingPixels !== null) {
        hadFloatingSelection = true;
        targetBuffer = commitSelectionToBuffer(activeLayer.buffer, selection).buffer;
      }
    }

    const outlined = applyAutoOutline(
      targetBuffer,
      outlineColor,
      outlineConnectivity,
      maskPoints,
    );

    if (hadFloatingSelection) {
      setSelection(null);
    }

    if (outlined.changed || hadFloatingSelection) {
      commitActiveLayerBuffer(outlined.buffer);
    }
  }, [
    activeLayer.visible,
    activeLayer.alphaLock,
    activeLayer.buffer,
    selection,
    outlineColor,
    outlineConnectivity,
    showNotice,
    setSelection,
    commitActiveLayerBuffer,
  ]);

  const transformAction = useCallback(
    (action: TransformAction) => {
      if (!activeLayer.visible) {
        showNotice('error', 'Unhide the active layer before transforming.');
        return;
      }

      if (selection) {
        const transformed = transformSelection(activeLayer.buffer, selection, action);
        setSelection(transformed);
        showNotice('info', `${TRANSFORM_LABELS[action]} (selection)`);
        return;
      }

      const result = transformPixelBuffer(activeLayer.buffer, action);
      if (result.changed) {
        commitActiveLayerBuffer(result.buffer);
        showNotice('info', `${TRANSFORM_LABELS[action]} (layer)`);
      }
    },
    [
      activeLayer.visible,
      activeLayer.buffer,
      selection,
      setSelection,
      commitActiveLayerBuffer,
      showNotice,
    ],
  );

  const wrapOffsetAction = useCallback(
    (deltaX: number, deltaY: number) => {
      if (!activeLayer.visible) {
        showNotice('error', 'Unhide the active layer before wrapping.');
        return;
      }

      let targetBuffer = activeLayer.buffer;
      let hadFloatingSelection = false;
      if (selection && selection.floatingPixels !== null) {
        hadFloatingSelection = true;
        targetBuffer = commitSelectionToBuffer(activeLayer.buffer, selection).buffer;
      }
      if (selection) {
        setSelection(null);
      }

      const wrapped = wrapOffsetPixelBuffer(targetBuffer, deltaX, deltaY);
      if (wrapped.changed) {
        commitActiveLayerBuffer(wrapped.buffer);
        const sx = deltaX > 0 ? `+${deltaX}` : `${deltaX}`;
        const sy = deltaY > 0 ? `+${deltaY}` : `${deltaY}`;
        showNotice('info', `Wrapped layer (${sx}, ${sy} px)`);
      } else if (hadFloatingSelection) {
        commitActiveLayerBuffer(targetBuffer);
      }
    },
    [
      activeLayer.visible,
      activeLayer.buffer,
      selection,
      setSelection,
      commitActiveLayerBuffer,
      showNotice,
    ],
  );

  const replaceColorAction = useCallback(
    (sourceColor: HexColor, targetColor: HexColor) => {
      if (!activeLayer.visible) {
        showNotice('error', 'Unhide the active layer before replacing colors.');
        return;
      }

      let targetBuffer = activeLayer.buffer;
      let maskPoints: GridPoint[] | null = null;
      let hadFloatingSelection = false;

      if (selection) {
        maskPoints = getTranslatedSelectionPoints(selection);
        if (selection.floatingPixels !== null) {
          hadFloatingSelection = true;
          targetBuffer = commitSelectionToBuffer(activeLayer.buffer, selection).buffer;
        }
      }

      const result = replaceColorInBuffer(
        targetBuffer,
        sourceColor,
        targetColor,
        maskPoints,
      );

      if (hadFloatingSelection) {
        setSelection(null);
      }

      if (result.changed) {
        commitActiveLayerBuffer(result.buffer);
        showNotice(
          'info',
          `Replaced ${result.replacedCount} px (${sourceColor.toUpperCase()} → ${targetColor.toUpperCase()})`,
        );
      } else {
        if (hadFloatingSelection) {
          commitActiveLayerBuffer(targetBuffer);
        }
        showNotice(
          'info',
          `No ${sourceColor.toUpperCase()} pixels found in ${selection ? 'selection' : 'active layer'}`,
        );
      }
    },
    [
      activeLayer.visible,
      activeLayer.buffer,
      selection,
      setSelection,
      commitActiveLayerBuffer,
      showNotice,
    ],
  );

  return {
    commitActiveSelection,
    flushSelectionIfPresent,
    clearSelection,
    prepareDocumentsForSave,
    deleteSelection,
    nudgeSelection,
    selectAll,
    invertSelectionAction,
    captureBrushFromSelectionAction,
    cropToSelectionAction,
    applyAutoOutlineAction,
    transformAction,
    wrapOffsetAction,
    replaceColorAction,
  };
}
