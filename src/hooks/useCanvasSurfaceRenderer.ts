import { useCallback, useEffect, useMemo } from 'react';
import type { MutableRefObject, RefObject } from 'react';
import {
  buildHoverFootprintOverlay,
  renderLayerStackToCanvas,
} from '../engine/canvasRenderer';
import { getTranslatedSelectionPoints } from '../engine/selection';
import type {
  CanvasHoverOverlay,
  CanvasPreviewOverlay,
  CanvasSelectionOverlay,
  CanvasToolOptions,
  GridPoint,
  LayerStack,
  PixelBuffer,
  PixelSelection,
} from '../types';
import {
  buildShapePreviewOverlay,
  getLassoPreviewPoints,
  getMarqueePreviewPoints,
} from './canvasInteractionSessions';
import type {
  InteractionSession,
  LassoSession,
  MarqueeSession,
  ShapeSession,
} from './canvasInteractionSessions';

export interface UseCanvasSurfaceRendererParams {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  sessionRef: MutableRefObject<InteractionSession>;
  layerStack: LayerStack;
  activeLayerBuffer: PixelBuffer;
  activeLayerAlphaLock: boolean;
  isActiveLayerEditable: boolean;
  isRightClickSampling: boolean;
  suppressHoverPreview: boolean;
  hoverPoint: GridPoint | null;
  toolOptions: CanvasToolOptions;
  selection: PixelSelection | null;
  pixelScale: number;
  zoom: number;
}

export interface UseCanvasSurfaceRendererResult {
  hasCanvasHoverOverlay: boolean;
  drawStackToCanvas: (
    activeLayerDraft?: PixelBuffer | null,
    previewOverlay?: CanvasPreviewOverlay | null,
    selectionOverlay?: CanvasSelectionOverlay | null,
    hoverOverlay?: CanvasHoverOverlay | null,
  ) => void;
  renderShapeSession: (session: ShapeSession) => void;
  renderMarqueeSession: (session: MarqueeSession) => void;
  renderLassoSession: (session: LassoSession) => void;
  renderSelectionState: (
    targetSelection: PixelSelection | null,
    hoverOverlay?: CanvasHoverOverlay | null,
  ) => void;
}

/**
 * Synchronizes non-destructive `<canvas>` surface rendering with the active
 * `LayerStack`, live pointer interaction overlays, selection marquees, and
 * brush/mirror hover footprints.
 */
export function useCanvasSurfaceRenderer({
  canvasRef,
  sessionRef,
  layerStack,
  activeLayerBuffer,
  activeLayerAlphaLock,
  isActiveLayerEditable,
  isRightClickSampling,
  suppressHoverPreview,
  hoverPoint,
  toolOptions,
  selection,
  pixelScale,
  zoom,
}: UseCanvasSurfaceRendererParams): UseCanvasSurfaceRendererResult {
  const {
    showGrid,
    majorGridInterval,
    symmetryMode,
    referenceOverlay,
    onionSkinOverlay,
  } = toolOptions;

  const drawStackToCanvas = useCallback(
    (
      activeLayerDraft: PixelBuffer | null = null,
      previewOverlay: CanvasPreviewOverlay | null = null,
      selectionOverlay: CanvasSelectionOverlay | null = null,
      hoverOverlay: CanvasHoverOverlay | null = null,
    ) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return;
      }
      renderLayerStackToCanvas(
        ctx,
        layerStack,
        {
          pixelScale,
          zoom,
          showGrid,
          majorGridInterval,
          symmetryMode,
          referenceOverlay,
          onionSkinOverlay,
          previewOverlay,
          selectionOverlay,
          hoverOverlay,
        },
        activeLayerDraft,
      );
    },
    [
      canvasRef,
      layerStack,
      pixelScale,
      zoom,
      showGrid,
      majorGridInterval,
      symmetryMode,
      referenceOverlay,
      onionSkinOverlay,
    ],
  );

  const renderShapeSession = useCallback(
    (session: ShapeSession) => {
      const overlay = buildShapePreviewOverlay(
        session,
        layerStack,
        activeLayerBuffer,
        activeLayerAlphaLock,
        toolOptions,
      );
      drawStackToCanvas(null, overlay);
    },
    [
      layerStack,
      activeLayerBuffer,
      activeLayerAlphaLock,
      toolOptions,
      drawStackToCanvas,
    ],
  );

  const renderMarqueeSession = useCallback(
    (session: MarqueeSession) => {
      const maskPoints = getMarqueePreviewPoints(session, layerStack);
      drawStackToCanvas(null, null, { points: maskPoints });
    },
    [layerStack, drawStackToCanvas],
  );

  const renderLassoSession = useCallback(
    (session: LassoSession) => {
      const maskPoints = getLassoPreviewPoints(session, layerStack);
      drawStackToCanvas(null, null, { points: maskPoints });
    },
    [layerStack, drawStackToCanvas],
  );

  const activeHoverOverlay = useMemo<CanvasHoverOverlay | null>(
    () =>
      isActiveLayerEditable && !isRightClickSampling && !suppressHoverPreview
        ? buildHoverFootprintOverlay(
            hoverPoint,
            activeLayerBuffer,
            activeLayerAlphaLock,
            toolOptions,
          )
        : null,
    [
      isActiveLayerEditable,
      isRightClickSampling,
      suppressHoverPreview,
      hoverPoint,
      activeLayerBuffer,
      activeLayerAlphaLock,
      toolOptions,
    ],
  );

  const renderSelectionState = useCallback(
    (
      targetSelection: PixelSelection | null,
      hoverOverlay: CanvasHoverOverlay | null = null,
    ) => {
      if (!targetSelection) {
        drawStackToCanvas(null, null, null, hoverOverlay);
        return;
      }
      drawStackToCanvas(
        targetSelection.baseLayerBuffer,
        null,
        {
          points: getTranslatedSelectionPoints(targetSelection),
          floatingPixels: targetSelection.floatingPixels,
        },
        hoverOverlay,
      );
    },
    [drawStackToCanvas],
  );

  // Re-render whenever layer stack, selection, hover footprint, zoom, pixelScale, or grid changes.
  useEffect(() => {
    const session = sessionRef.current;
    if (session.kind === 'shape') {
      renderShapeSession(session);
      return;
    }
    if (session.kind === 'marquee') {
      renderMarqueeSession(session);
      return;
    }
    if (session.kind === 'lasso') {
      renderLassoSession(session);
      return;
    }
    if (
      session.kind === 'move-selection' ||
      session.kind === 'scale-selection' ||
      session.kind === 'rotate-selection'
    ) {
      renderSelectionState(session.selection);
      return;
    }
    if (
      session.kind === 'stroke' ||
      session.kind === 'shade' ||
      session.kind === 'gradient'
    ) {
      drawStackToCanvas(session.draftBuffer, null, null);
      return;
    }
    renderSelectionState(selection, activeHoverOverlay);
  }, [
    sessionRef,
    selection,
    activeHoverOverlay,
    drawStackToCanvas,
    renderShapeSession,
    renderMarqueeSession,
    renderLassoSession,
    renderSelectionState,
  ]);

  return {
    hasCanvasHoverOverlay: activeHoverOverlay !== null,
    drawStackToCanvas,
    renderShapeSession,
    renderMarqueeSession,
    renderLassoSession,
    renderSelectionState,
  };
}
