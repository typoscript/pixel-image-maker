import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_ANIMATION_FPS,
  DEFAULT_ICO_SIZES,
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
  normalizeAnimationFrames,
  svgStringToDataUrl,
  triggerBlobDownload,
} from '../engine/exporters';
import {
  formatSpriteSheetMetadataJson,
  packSpriteSheet,
  trimAndPadPixelBuffer,
} from '../engine/exportTransforms';
import type { SpriteSheetLayout } from '../engine/exportTransforms';
import { compositeLayers } from '../engine/layers';
import { countOpaquePixels } from '../engine/pixelBuffer';
import { useTransientCopy } from '../hooks/useTransientCopy';
import type { CanvasDocument, ExportFormat, HexColor, PixelBuffer } from '../types';
import { Modal } from './Modal';
import { AnimatedGifOptionsSection } from './export/AnimatedGifOptionsSection';
import { ExportFormatOptions } from './export/ExportFormatOptions';
import { ExportMetaBox } from './export/ExportMetaBox';
import { ExportPreviewPanel } from './export/ExportPreviewPanel';
import { SpriteSheetOptionsSection } from './export/SpriteSheetOptionsSection';
import {
  EXPORT_FORMAT_OPTIONS,
  FORMAT_LABELS,
  PADDING_CHOICES,
  buildDefaultFilename,
} from './export/exportModalUtils';
import type { ExportSourceMode } from './export/exportModalUtils';

export interface ExportModalProps {
  isOpen: boolean;
  buffer: PixelBuffer;
  documentName?: string;
  documents?: readonly CanvasDocument[];
  initialAnimationFps?: number;
  onClose: () => void;
}

/**
 * Modal dialog for previewing and downloading crisp PNG, optimized SVG,
 * WebP, JPG, multi-size ICO (Favicon), multi-tab Sprite Sheets (+ JSON metadata),
 * and multi-tab Animated GIF exports, with optional transparent border trimming
 * and uniform grid-pixel padding.
 */
export function ExportModal({
  isOpen,
  buffer,
  documentName,
  documents = [],
  initialAnimationFps = DEFAULT_ANIMATION_FPS,
  onClose,
}: ExportModalProps) {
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
  const [gifFps, setGifFps] = useState<number>(() =>
    clampAnimationFps(initialAnimationFps),
  );
  const [gifLoopInfinite, setGifLoopInfinite] = useState<boolean>(true);
  const [useBackground, setUseBackground] = useState<boolean>(false);
  const [backgroundColor, setBackgroundColor] = useState<HexColor>('#ffffff');
  const [filename, setFilename] = useState<string>(() =>
    buildDefaultFilename('active', documentName, buffer.width, buffer.height, 1),
  );
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const resetSvgCopy = svgCopy.reset;
  const resetJsonCopy = jsonCopy.reset;

  useEffect(() => {
    if (isOpen) {
      hasEditedFilenameRef.current = false;
      resetSvgCopy();
      resetJsonCopy();
      setErrorMessage(null);
      setGifFps(clampAnimationFps(initialAnimationFps));
      if (!canExportMultiTab) {
        setSourceMode('active');
      } else {
        setSheetColumns((prev) =>
          Math.max(
            1,
            Math.min(documents.length, prev || Math.ceil(Math.sqrt(documents.length))),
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

  const exportDimensions = useMemo(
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

  const previewUrl = useMemo(() => {
    if (!isOpen) {
      return '';
    }
    if (isAnimatedGif) {
      if (gifFrameBuffers.length === 0) {
        return '';
      }
      // Keep live GIF preview crisp & fast by capping preview scale so large 100x100 canvases stay responsive.
      const longestSide = Math.max(exportDimensions.width, exportDimensions.height);
      const previewScale = Math.max(
        1,
        Math.min(scale, Math.max(1, Math.floor(256 / Math.max(1, longestSide)))),
      );
      return exportFramesToGifDataUrl(gifFrameBuffers, {
        scale: previewScale,
        fps: gifFps,
        backgroundColor: effectiveBackground,
        loopCount: gifLoopInfinite ? 0 : 1,
        trimEachFrame: trimTransparent,
        padding,
      });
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
    gifFrameBuffers,
    exportDimensions.width,
    exportDimensions.height,
    gifFps,
    gifLoopInfinite,
    trimTransparent,
    padding,
    effectiveFormat,
    exportBuffer,
    scale,
    effectiveBackground,
    quality,
    svgMarkup,
    icoSizes,
  ]);

  const outputWidth = exportDimensions.width * scale;
  const outputHeight = exportDimensions.height * scale;
  const wasTrimmedOrPadded =
    !isMultiTabExport &&
    (exportBuffer.width !== buffer.width || exportBuffer.height !== buffer.height);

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

  const handleDownload = async (): Promise<void> => {
    setIsExporting(true);
    setErrorMessage(null);
    try {
      if (isAnimatedGif) {
        const blob = exportFramesToGifBlob(gifFrameBuffers, {
          scale,
          fps: gifFps,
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

  const downloadLabel = isExporting
    ? 'Exporting...'
    : isAnimatedGif
      ? 'Download Animated GIF'
      : isSpriteSheet
        ? `Download Sheet ${FORMAT_LABELS[effectiveFormat]}`
        : `Download ${FORMAT_LABELS[effectiveFormat]}`;

  return (
    <Modal
      isOpen={isOpen}
      title="Export Artwork"
      titleId="export-modal-title"
      closeLabel="Close Export Dialog"
      wide
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={isExporting}
            onClick={() => {
              void handleDownload();
            }}
          >
            {downloadLabel}
          </button>
        </>
      }
    >
      <div className="modal-grid">
        <div className="modal-controls">
          <div className="field-group">
            <span className="field-label">Source</span>
            <div className="segmented-control" role="tablist" aria-label="Export Source">
              <button
                type="button"
                role="tab"
                aria-selected={effectiveSourceMode === 'active'}
                className={`segmented-btn ${effectiveSourceMode === 'active' ? 'is-active' : ''}`}
                onClick={() => handleChangeSourceMode('active')}
              >
                Active Tab
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isSpriteSheet}
                disabled={!canExportMultiTab}
                title={
                  canExportMultiTab
                    ? `Pack all ${documents.length} open canvas tabs into a single sprite sheet`
                    : 'Open 2 or more canvas tabs to export a combined sprite sheet'
                }
                className={`segmented-btn ${isSpriteSheet ? 'is-active' : ''}`}
                onClick={() => handleChangeSourceMode('spritesheet')}
              >
                Sheet ({Math.max(1, documents.length)})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isAnimatedGif}
                disabled={!canExportMultiTab}
                title={
                  canExportMultiTab
                    ? `Export all ${documents.length} open canvas tabs as an Animated GIF`
                    : 'Open 2 or more canvas tabs to export an Animated GIF'
                }
                className={`segmented-btn ${isAnimatedGif ? 'is-active' : ''}`}
                onClick={() => handleChangeSourceMode('gif')}
              >
                Anim GIF ({Math.max(1, documents.length)})
              </button>
            </div>
          </div>

          {!isAnimatedGif && (
            <div className="field-group">
              <span className="field-label">Format</span>
              <div className="segmented-control" role="tablist" aria-label="Export Format">
                {EXPORT_FORMAT_OPTIONS.map((option) => {
                  const disabledForSheet = isSpriteSheet && option.value === 'ico';
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="tab"
                      disabled={disabledForSheet}
                      title={
                        disabledForSheet
                          ? 'ICO format is available for single-tab exports'
                          : undefined
                      }
                      aria-selected={effectiveFormat === option.value}
                      className={`segmented-btn ${effectiveFormat === option.value ? 'is-active' : ''}`}
                      onClick={() => setFormat(option.value)}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {isAnimatedGif && (
            <AnimatedGifOptionsSection
              fps={gifFps}
              loopInfinite={gifLoopInfinite}
              onChangeFps={(nextFps) => setGifFps(clampAnimationFps(nextFps))}
              onChangeLoopInfinite={setGifLoopInfinite}
            />
          )}

          <div className="field-group">
            <div className="panel-header">
              <span className="field-label">Crop &amp; Padding (Grid px)</span>
              <button
                type="button"
                className={`export-toggle-chip ${trimTransparent ? 'is-active' : ''}`}
                aria-pressed={trimTransparent}
                title={
                  isMultiTabExport
                    ? 'Crop transparent outer margins from every tab before centering'
                    : 'Automatically crop empty transparent borders around opaque pixels'
                }
                onClick={() => setTrimTransparent((prev) => !prev)}
              >
                {trimTransparent ? '✓ ' : ''}
                {isMultiTabExport ? 'Trim Each Frame' : 'Trim Transparent'}
              </button>
            </div>
            <div className="padding-grid" role="group" aria-label="Export Padding">
              {PADDING_CHOICES.map((pad) => (
                <button
                  key={pad}
                  type="button"
                  className={`preset-btn ${padding === pad ? 'is-active' : ''}`}
                  aria-pressed={padding === pad}
                  onClick={() => setPadding(pad)}
                >
                  {pad}px
                </button>
              ))}
            </div>
          </div>

          {isSpriteSheet && (
            <SpriteSheetOptionsSection
              sheetLayout={sheetLayout}
              sheetColumns={sheetColumns}
              sheetSpacing={sheetSpacing}
              maxColumns={documents.length}
              onChangeLayout={setSheetLayout}
              onChangeColumns={setSheetColumns}
              onChangeSpacing={setSheetSpacing}
            />
          )}

          <ExportFormatOptions
            isIco={isIco}
            isJpeg={isJpeg}
            supportsQuality={supportsQuality}
            scale={scale}
            qualityPercent={qualityPercent}
            icoSizes={icoSizes}
            useBackground={useBackground}
            backgroundColor={backgroundColor}
            onChangeScale={setScale}
            onToggleIcoSize={handleToggleIcoSize}
            onChangeQualityPercent={setQualityPercent}
            onChangeUseBackground={setUseBackground}
            onChangeBackgroundColor={setBackgroundColor}
          />

          <label className="field-group">
            <span className="field-label">Filename</span>
            <input
              type="text"
              className="field-input"
              value={filename}
              aria-label="Export Filename"
              onChange={(event) => {
                hasEditedFilenameRef.current = true;
                setFilename(event.target.value);
              }}
            />
          </label>

          <ExportMetaBox
            isSpriteSheet={isSpriteSheet}
            isAnimatedGif={isAnimatedGif}
            isIco={isIco}
            effectiveFormat={effectiveFormat}
            sourceDimensions={{ width: buffer.width, height: buffer.height }}
            exportDimensions={exportDimensions}
            outputWidth={outputWidth}
            outputHeight={outputHeight}
            wasTrimmedOrPadded={wasTrimmedOrPadded}
            spriteSheetResult={spriteSheetResult}
            gifFrameCount={gifFrameBuffers.length}
            gifFps={gifFps}
            gifLoopInfinite={gifLoopInfinite}
            icoSizes={icoSizes}
            optimizedRectCount={optimizedRects.length}
            opaquePixelCount={opaquePixelCount}
          />
        </div>

        <ExportPreviewPanel
          isSpriteSheet={isSpriteSheet}
          isAnimatedGif={isAnimatedGif}
          effectiveFormat={effectiveFormat}
          previewUrl={previewUrl}
          spriteSheetJson={spriteSheetJson}
          svgMarkup={svgMarkup}
          svgCopyStatus={svgCopy.status}
          jsonCopyStatus={jsonCopy.status}
          onCopySvg={() => {
            void svgCopy.copyText(svgMarkup);
          }}
          onCopyJson={() => {
            void jsonCopy.copyText(spriteSheetJson);
          }}
          onDownloadJson={handleDownloadSpriteSheetJson}
        />
      </div>

      {errorMessage && (
        <p className="validation-error" role="alert">
          {errorMessage}
        </p>
      )}
    </Modal>
  );
}
