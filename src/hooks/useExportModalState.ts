import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FORMAT_LABELS,
  buildDefaultFilename,
} from '../components/export/exportModalUtils';
import type { ExportSourceMode } from '../components/export/exportModalUtils';
import {
  DEFAULT_ANIMATION_FPS,
  DEFAULT_ICO_SIZES,
  buildPlaybackSequenceIndices,
  clampAnimationFps,
  computeOptimizedSvgRects,
  downloadPixelBuffer,
  exportBufferToIcoPreviewDataUrl,
  exportBufferToJpegDataUrl,
  exportBufferToPngDataUrl,
  exportBufferToSvgString,
  exportBufferToWebpDataUrl,
  exportFramesToGifBlob,
  exportFramesToGifDataUrl,
  getEffectiveFrameDurationMs,
  normalizeAnimationFrames,
  svgStringToDataUrl,
  triggerBlobDownload,
} from '../engine/exporters';
import {
  formatSpriteSheetMetadataJson,
  packSpriteSheet,
  trimAndPadPixelBuffer,
} from '../engine/exportTransforms';
import type {
  SpriteSheetLayout,
  SpriteSheetResult,
} from '../engine/exportTransforms';
import { compositeLayers } from '../engine/layers';
import { countOpaquePixels } from '../engine/pixelBuffer';
import type {
  AnimationDirection,
  CanvasDocument,
  ExportFormat,
  GridDimensions,
  HexColor,
  PixelBuffer,
} from '../types';
import { useTransientCopy } from './useTransientCopy';
import type { TransientCopyStatus } from './useTransientCopy';

const GIF_PREVIEW_DEBOUNCE_MS = 120;

export interface UseExportModalStateOptions {
  isOpen: boolean;
  buffer: PixelBuffer;
  documentName?: string;
  documents: readonly CanvasDocument[];
  initialAnimationFps?: number;
  initialAnimationDirection?: AnimationDirection;
}

export interface UseExportModalStateResult {
  canExportMultiTab: boolean;
  effectiveSourceMode: ExportSourceMode;
  isSpriteSheet: boolean;
  isAnimatedGif: boolean;
  isMultiTabExport: boolean;
  effectiveFormat: ExportFormat;
  isJpeg: boolean;
  isIco: boolean;
  supportsQuality: boolean;
  scale: number;
  qualityPercent: number;
  icoSizes: readonly number[];
  trimTransparent: boolean;
  padding: number;
  sheetLayout: SpriteSheetLayout;
  sheetColumns: number;
  sheetSpacing: number;
  gifFps: number;
  gifDirection: AnimationDirection;
  gifLoopInfinite: boolean;
  gifCustomTimingCount: number;
  gifTotalDurationMs: number;
  useBackground: boolean;
  backgroundColor: HexColor;
  filename: string;
  isExporting: boolean;
  errorMessage: string | null;
  exportDimensions: GridDimensions;
  outputWidth: number;
  outputHeight: number;
  wasTrimmedOrPadded: boolean;
  spriteSheetResult: SpriteSheetResult | null;
  gifFrameCount: number;
  optimizedRectCount: number;
  opaquePixelCount: number;
  previewUrl: string;
  svgMarkup: string;
  spriteSheetJson: string;
  svgCopyStatus: TransientCopyStatus;
  jsonCopyStatus: TransientCopyStatus;
  downloadLabel: string;
  setFormat: (nextFormat: ExportFormat) => void;
  setScale: (nextScale: number) => void;
  setQualityPercent: (nextQuality: number) => void;
  toggleTrimTransparent: () => void;
  setPadding: (nextPadding: number) => void;
  setSheetLayout: (nextLayout: SpriteSheetLayout) => void;
  setSheetColumns: (nextColumns: number) => void;
  setSheetSpacing: (nextSpacing: number) => void;
  setGifFps: (nextFps: number) => void;
  setGifDirection: (nextDirection: AnimationDirection) => void;
  setGifLoopInfinite: (loopInfinite: boolean) => void;
  setUseBackground: (useBg: boolean) => void;
  setBackgroundColor: (nextColor: HexColor) => void;
  handleChangeSourceMode: (nextMode: ExportSourceMode) => void;
  handleToggleIcoSize: (size: number) => void;
  handleChangeFilename: (nextFilename: string) => void;
  handleDownload: () => Promise<void>;
  handleCopySvg: () => void;
  handleCopyJson: () => void;
  handleDownloadSpriteSheetJson: () => void;
}

/**
 * Manages ExportModal state, derived multi-tab sprite sheet / animation frames,
 * format-specific previews (with debounced Animated GIF preview encoding),
 * clipboard copy feedback, and file downloads.
 */
export function useExportModalState({
  isOpen,
  buffer,
  documentName,
  documents,
  initialAnimationFps = DEFAULT_ANIMATION_FPS,
  initialAnimationDirection = 'forward',
}: UseExportModalStateOptions): UseExportModalStateResult {
  const hasEditedFilenameRef = useRef<boolean>(false);
  const svgCopy = useTransientCopy();
  const jsonCopy = useTransientCopy();

  const canExportMultiTab = documents.length > 1;

  const [sourceMode, setSourceMode] = useState<ExportSourceMode>('active');
  const [format, setFormat] = useState<ExportFormat>('png');
  const [scale, setScale] = useState<number>(8);
  const [qualityPercent, setQualityPercent] = useState<number>(92);
  const [icoSizes, setIcoSizes] = useState<number[]>([...DEFAULT_ICO_SIZES]);
  const [trimTransparent, setTrimTransparent] = useState<boolean>(false);
  const [padding, setPadding] = useState<number>(0);
  const [sheetLayout, setSheetLayout] = useState<SpriteSheetLayout>('strip');
  const [sheetColumns, setSheetColumns] = useState<number>(2);
  const [sheetSpacing, setSheetSpacing] = useState<number>(0);
  const [gifFps, setGifFpsState] = useState<number>(() =>
    clampAnimationFps(initialAnimationFps),
  );
  const [gifDirection, setGifDirection] = useState<AnimationDirection>(
    initialAnimationDirection,
  );
  const [gifLoopInfinite, setGifLoopInfinite] = useState<boolean>(true);
  const [useBackground, setUseBackground] = useState<boolean>(false);
  const [backgroundColor, setBackgroundColor] = useState<HexColor>('#ffffff');
  const [filename, setFilename] = useState<string>(() =>
    buildDefaultFilename('active', documentName, buffer.width, buffer.height, 1),
  );
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [gifPreviewUrl, setGifPreviewUrl] = useState<string>('');
  const hasRenderedGifPreviewRef = useRef<boolean>(false);

  const resetSvgCopy = svgCopy.reset;
  const resetJsonCopy = jsonCopy.reset;

  useEffect(() => {
    if (isOpen) {
      hasEditedFilenameRef.current = false;
      resetSvgCopy();
      resetJsonCopy();
      setErrorMessage(null);
      setGifFpsState(clampAnimationFps(initialAnimationFps));
      setGifDirection(initialAnimationDirection);
      if (!canExportMultiTab) {
        setSourceMode('active');
      } else {
        setSheetColumns((prev) =>
          Math.max(
            1,
            Math.min(
              documents.length,
              prev || Math.ceil(Math.sqrt(documents.length)),
            ),
          ),
        );
      }
    } else {
      resetSvgCopy();
      resetJsonCopy();
    }
  }, [
    isOpen,
    canExportMultiTab,
    documents.length,
    initialAnimationFps,
    initialAnimationDirection,
    resetSvgCopy,
    resetJsonCopy,
  ]);

  const effectiveSourceMode: ExportSourceMode =
    (sourceMode === 'spritesheet' || sourceMode === 'gif') && canExportMultiTab
      ? sourceMode
      : 'active';

  const isSpriteSheet = effectiveSourceMode === 'spritesheet';
  const isAnimatedGif = effectiveSourceMode === 'gif';
  const isMultiTabExport = isSpriteSheet || isAnimatedGif;

  // Composite all open tabs only while modal is open in Sprite Sheet or Animated GIF mode.
  const multiTabFrames = useMemo(() => {
    if (!isOpen || !isMultiTabExport) {
      return [];
    }
    return documents.map((doc) => ({
      name: doc.name,
      buffer: compositeLayers(doc.history.present),
    }));
  }, [isOpen, isMultiTabExport, documents]);

  const spriteSheetResult = useMemo(() => {
    if (!isOpen || !isSpriteSheet) {
      return null;
    }
    return packSpriteSheet(multiTabFrames, {
      layout: sheetLayout,
      columns: sheetColumns,
      spacing: sheetSpacing,
      padding,
      trimEachFrame: trimTransparent,
    });
  }, [
    isOpen,
    isSpriteSheet,
    multiTabFrames,
    sheetLayout,
    sheetColumns,
    sheetSpacing,
    padding,
    trimTransparent,
  ]);

  const gifFrameBuffers = useMemo(
    () => multiTabFrames.map((frame) => frame.buffer),
    [multiTabFrames],
  );

  const gifFrameDurationsMs = useMemo(
    () => documents.map((doc) => doc.frameDurationMs),
    [documents],
  );

  const gifCustomTimingCount = useMemo(
    () => gifFrameDurationsMs.filter((ms) => ms !== undefined).length,
    [gifFrameDurationsMs],
  );

  const gifSequenceIndices = useMemo(
    () => buildPlaybackSequenceIndices(gifFrameBuffers.length, gifDirection),
    [gifFrameBuffers.length, gifDirection],
  );

  const gifTotalDurationMs = useMemo(
    () =>
      gifSequenceIndices.reduce(
        (sum, idx) =>
          sum + getEffectiveFrameDurationMs(gifFrameDurationsMs[idx], gifFps),
        0,
      ),
    [gifSequenceIndices, gifFrameDurationsMs, gifFps],
  );

  const normalizedGifInfo = useMemo(() => {
    if (!isOpen || !isAnimatedGif || gifFrameBuffers.length === 0) {
      return null;
    }
    return normalizeAnimationFrames(gifFrameBuffers, trimTransparent, padding);
  }, [isOpen, isAnimatedGif, gifFrameBuffers, trimTransparent, padding]);

  const exportBuffer = useMemo<PixelBuffer>(() => {
    if (!isOpen) {
      return buffer;
    }
    if (isSpriteSheet && spriteSheetResult) {
      return spriteSheetResult.buffer;
    }
    return trimAndPadPixelBuffer(buffer, {
      trimTransparent,
      padding,
    });
  }, [isOpen, isSpriteSheet, spriteSheetResult, buffer, trimTransparent, padding]);

  const exportDimensions = useMemo<GridDimensions>(
    () =>
      isAnimatedGif && normalizedGifInfo
        ? { width: normalizedGifInfo.width, height: normalizedGifInfo.height }
        : { width: exportBuffer.width, height: exportBuffer.height },
    [isAnimatedGif, normalizedGifInfo, exportBuffer.width, exportBuffer.height],
  );

  // Keep auto-generated filename synced with active dimensions/mode unless user typed a custom name.
  useEffect(() => {
    if (!isOpen || hasEditedFilenameRef.current) {
      return;
    }
    setFilename(
      buildDefaultFilename(
        effectiveSourceMode,
        documentName,
        exportDimensions.width,
        exportDimensions.height,
        documents.length,
      ),
    );
  }, [
    isOpen,
    effectiveSourceMode,
    documentName,
    exportDimensions.width,
    exportDimensions.height,
    documents.length,
  ]);

  const effectiveFormat: ExportFormat =
    isSpriteSheet && format === 'ico' ? 'png' : format;
  const isJpeg = !isAnimatedGif && effectiveFormat === 'jpeg';
  const isIco = !isAnimatedGif && effectiveFormat === 'ico';
  const supportsQuality =
    !isAnimatedGif && (effectiveFormat === 'webp' || effectiveFormat === 'jpeg');
  const quality = qualityPercent / 100;
  const effectiveBackground: HexColor | null =
    isJpeg || useBackground ? backgroundColor : null;

  const opaquePixelCount = useMemo(
    () =>
      isOpen && !isAnimatedGif && effectiveFormat === 'svg'
        ? countOpaquePixels(exportBuffer)
        : 0,
    [isOpen, isAnimatedGif, effectiveFormat, exportBuffer],
  );

  // Compute merged SVG rectangles once and reuse across count badge, markup, and preview URL.
  const optimizedRects = useMemo(
    () =>
      isOpen && !isAnimatedGif && effectiveFormat === 'svg'
        ? computeOptimizedSvgRects(exportBuffer)
        : [],
    [isOpen, isAnimatedGif, effectiveFormat, exportBuffer],
  );

  const svgMarkup = useMemo(() => {
    if (!isOpen || isAnimatedGif || effectiveFormat !== 'svg') {
      return '';
    }
    return exportBufferToSvgString(
      exportBuffer,
      {
        scale,
        backgroundColor: effectiveBackground,
      },
      optimizedRects,
    );
  }, [
    isOpen,
    isAnimatedGif,
    effectiveFormat,
    exportBuffer,
    scale,
    effectiveBackground,
    optimizedRects,
  ]);

  const spriteSheetJson = useMemo(() => {
    if (!isOpen || !spriteSheetResult) {
      return '';
    }
    return formatSpriteSheetMetadataJson(spriteSheetResult, scale);
  }, [isOpen, spriteSheetResult, scale]);

  // Debounce Animated GIF preview encoding while adjusting controls on large multi-tab canvases.
  useEffect(() => {
    if (!isOpen || !isAnimatedGif || gifFrameBuffers.length === 0) {
      hasRenderedGifPreviewRef.current = false;
      setGifPreviewUrl('');
      return;
    }

    const encodePreview = (): void => {
      const longestSide = Math.max(exportDimensions.width, exportDimensions.height);
      const previewScale = Math.max(
        1,
        Math.min(scale, Math.max(1, Math.floor(256 / Math.max(1, longestSide)))),
      );
      const nextUrl = exportFramesToGifDataUrl(gifFrameBuffers, {
        scale: previewScale,
        fps: gifFps,
        direction: gifDirection,
        frameDurationsMs: gifFrameDurationsMs,
        backgroundColor: effectiveBackground,
        loopCount: gifLoopInfinite ? 0 : 1,
        trimEachFrame: trimTransparent,
        padding,
      });
      hasRenderedGifPreviewRef.current = true;
      setGifPreviewUrl(nextUrl);
    };

    if (!hasRenderedGifPreviewRef.current) {
      encodePreview();
      return;
    }

    const timer = window.setTimeout(encodePreview, GIF_PREVIEW_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [
    isOpen,
    isAnimatedGif,
    gifFrameBuffers,
    exportDimensions.width,
    exportDimensions.height,
    scale,
    gifFps,
    gifDirection,
    gifFrameDurationsMs,
    effectiveBackground,
    gifLoopInfinite,
    trimTransparent,
    padding,
  ]);

  const staticPreviewUrl = useMemo(() => {
    if (!isOpen || isAnimatedGif) {
      return '';
    }

    switch (effectiveFormat) {
      case 'svg':
        return svgStringToDataUrl(svgMarkup);
      case 'png':
        return exportBufferToPngDataUrl(exportBuffer, {
          scale,
          backgroundColor: effectiveBackground,
        });
      case 'webp':
        return exportBufferToWebpDataUrl(exportBuffer, {
          scale,
          backgroundColor: effectiveBackground,
          quality,
        });
      case 'jpeg':
        return exportBufferToJpegDataUrl(exportBuffer, {
          scale,
          backgroundColor: effectiveBackground,
          quality,
        });
      case 'ico': {
        const largestIcoSize = icoSizes[icoSizes.length - 1] ?? 48;
        return exportBufferToIcoPreviewDataUrl(
          exportBuffer,
          Math.max(largestIcoSize, 64),
          effectiveBackground,
        );
      }
    }
  }, [
    isOpen,
    isAnimatedGif,
    effectiveFormat,
    exportBuffer,
    scale,
    effectiveBackground,
    quality,
    svgMarkup,
    icoSizes,
  ]);

  const previewUrl = isAnimatedGif ? gifPreviewUrl : staticPreviewUrl;
  const outputWidth = exportDimensions.width * scale;
  const outputHeight = exportDimensions.height * scale;
  const wasTrimmedOrPadded =
    !isMultiTabExport &&
    (exportBuffer.width !== buffer.width || exportBuffer.height !== buffer.height);

  const setGifFps = (nextFps: number): void => {
    setGifFpsState(clampAnimationFps(nextFps));
  };

  const toggleTrimTransparent = (): void => {
    setTrimTransparent((prev) => !prev);
  };

  const handleChangeSourceMode = (nextMode: ExportSourceMode): void => {
    setSourceMode(nextMode);
    if (nextMode === 'spritesheet') {
      if (format === 'ico') {
        setFormat('png');
      }
      setSheetColumns(Math.ceil(Math.sqrt(Math.max(1, documents.length))));
    }
  };

  const handleToggleIcoSize = (size: number): void => {
    setIcoSizes((prev) => {
      if (prev.includes(size)) {
        if (prev.length <= 1) {
          return prev;
        }
        return prev.filter((item) => item !== size);
      }
      return [...prev, size].sort((a, b) => a - b);
    });
  };

  const handleChangeFilename = (nextFilename: string): void => {
    hasEditedFilenameRef.current = true;
    setFilename(nextFilename);
  };

  const handleDownload = async (): Promise<void> => {
    setIsExporting(true);
    setErrorMessage(null);
    try {
      if (isAnimatedGif) {
        const blob = exportFramesToGifBlob(gifFrameBuffers, {
          scale,
          fps: gifFps,
          direction: gifDirection,
          frameDurationsMs: gifFrameDurationsMs,
          backgroundColor: effectiveBackground,
          loopCount: gifLoopInfinite ? 0 : 1,
          trimEachFrame: trimTransparent,
          padding,
        });
        const trimmedName = filename.trim() || 'animation';
        const gifFilename = trimmedName.toLowerCase().endsWith('.gif')
          ? trimmedName
          : `${trimmedName}.gif`;
        triggerBlobDownload(blob, gifFilename);
      } else {
        await downloadPixelBuffer(exportBuffer, {
          format: effectiveFormat,
          scale,
          backgroundColor: effectiveBackground,
          filename,
          quality,
          icoSizes,
        });
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to export image file.',
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadSpriteSheetJson = (): void => {
    if (!spriteSheetJson) {
      return;
    }
    const base =
      filename.trim().replace(/\.(png|svg|webp|jpe?g|ico|gif|json)$/i, '') ||
      'sprite-sheet';
    const blob = new Blob([spriteSheetJson], {
      type: 'application/json;charset=utf-8',
    });
    triggerBlobDownload(blob, `${base}.json`);
  };

  const handleCopySvg = (): void => {
    void svgCopy.copyText(svgMarkup);
  };

  const handleCopyJson = (): void => {
    void jsonCopy.copyText(spriteSheetJson);
  };

  const downloadLabel = isExporting
    ? 'Exporting...'
    : isAnimatedGif
      ? 'Download Animated GIF'
      : isSpriteSheet
        ? `Download Sheet ${FORMAT_LABELS[effectiveFormat]}`
        : `Download ${FORMAT_LABELS[effectiveFormat]}`;

  return {
    canExportMultiTab,
    effectiveSourceMode,
    isSpriteSheet,
    isAnimatedGif,
    isMultiTabExport,
    effectiveFormat,
    isJpeg,
    isIco,
    supportsQuality,
    scale,
    qualityPercent,
    icoSizes,
    trimTransparent,
    padding,
    sheetLayout,
    sheetColumns,
    sheetSpacing,
    gifFps,
    gifDirection,
    gifLoopInfinite,
    gifCustomTimingCount,
    gifTotalDurationMs,
    useBackground,
    backgroundColor,
    filename,
    isExporting,
    errorMessage,
    exportDimensions,
    outputWidth,
    outputHeight,
    wasTrimmedOrPadded,
    spriteSheetResult,
    gifFrameCount: gifSequenceIndices.length,
    optimizedRectCount: optimizedRects.length,
    opaquePixelCount,
    previewUrl,
    svgMarkup,
    spriteSheetJson,
    svgCopyStatus: svgCopy.status,
    jsonCopyStatus: jsonCopy.status,
    downloadLabel,
    setFormat,
    setScale,
    setQualityPercent,
    toggleTrimTransparent,
    setPadding,
    setSheetLayout,
    setSheetColumns,
    setSheetSpacing,
    setGifFps,
    setGifDirection,
    setGifLoopInfinite,
    setUseBackground,
    setBackgroundColor,
    handleChangeSourceMode,
    handleToggleIcoSize,
    handleChangeFilename,
    handleDownload,
    handleCopySvg,
    handleCopyJson,
    handleDownloadSpriteSheetJson,
  };
}
