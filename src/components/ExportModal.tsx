import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_ICO_SIZES,
  computeOptimizedSvgRects,
  downloadPixelBuffer,
  exportBufferToIcoPreviewDataUrl,
  exportBufferToJpegDataUrl,
  exportBufferToPngDataUrl,
  exportBufferToSvgString,
  exportBufferToWebpDataUrl,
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
import type { CanvasDocument, ExportFormat, HexColor, PixelBuffer } from '../types';
import { Modal } from './Modal';

export interface ExportModalProps {
  isOpen: boolean;
  buffer: PixelBuffer;
  documentName?: string;
  documents?: readonly CanvasDocument[];
  onClose: () => void;
}

type ExportSourceMode = 'active' | 'spritesheet';

const EXPORT_FORMAT_OPTIONS: readonly { value: ExportFormat; label: string }[] = [
  { value: 'png', label: 'PNG' },
  { value: 'svg', label: 'SVG' },
  { value: 'webp', label: 'WebP' },
  { value: 'jpeg', label: 'JPG' },
  { value: 'ico', label: 'ICO' },
];

const EXPORT_SCALES: readonly number[] = [1, 4, 8, 16];
const PADDING_CHOICES: readonly number[] = [0, 1, 2, 4, 8];
const SPACING_CHOICES: readonly number[] = [0, 1, 2, 4];
const ICO_SIZE_CHOICES: readonly number[] = [16, 32, 48, 64];

const FORMAT_LABELS: Record<ExportFormat, string> = {
  png: 'PNG',
  svg: 'SVG',
  webp: 'WebP',
  jpeg: 'JPG',
  ico: 'ICO',
};

function sanitizeFilenameBase(name: string | undefined, fallback: string): string {
  const sanitized = (name ?? fallback)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return sanitized || fallback;
}

function buildDefaultFilename(
  sourceMode: ExportSourceMode,
  documentName: string | undefined,
  width: number,
  height: number,
  frameCount: number,
): string {
  if (sourceMode === 'spritesheet') {
    return `sprite-sheet-${frameCount}frames-${width}x${height}`;
  }
  const base = sanitizeFilenameBase(documentName, 'pixel-art');
  return `${base}-${width}x${height}`;
}

/**
 * Modal dialog for previewing and downloading crisp PNG, optimized SVG,
 * WebP, JPG, and multi-size ICO (Favicon) exports, with optional transparent
 * border trimming, uniform padding, and multi-tab Sprite Sheet packing.
 */
export function ExportModal({
  isOpen,
  buffer,
  documentName,
  documents = [],
  onClose,
}: ExportModalProps) {
  const copyTimerRef = useRef<number | null>(null);
  const jsonCopyTimerRef = useRef<number | null>(null);
  const hasEditedFilenameRef = useRef<boolean>(false);

  const canExportSpriteSheet = documents.length > 1;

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
  const [useBackground, setUseBackground] = useState<boolean>(false);
  const [backgroundColor, setBackgroundColor] = useState<HexColor>('#ffffff');
  const [filename, setFilename] = useState<string>(() =>
    buildDefaultFilename('active', documentName, buffer.width, buffer.height, 1),
  );
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [jsonCopyStatus, setJsonCopyStatus] = useState<'idle' | 'copied' | 'failed'>(
    'idle',
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const clearTimers = (): void => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    if (jsonCopyTimerRef.current !== null) {
      window.clearTimeout(jsonCopyTimerRef.current);
      jsonCopyTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (isOpen) {
      hasEditedFilenameRef.current = false;
      setCopyStatus('idle');
      setJsonCopyStatus('idle');
      setErrorMessage(null);
      if (!canExportSpriteSheet) {
        setSourceMode('active');
      } else {
        setSheetColumns((prev) =>
          Math.max(1, Math.min(documents.length, prev || Math.ceil(Math.sqrt(documents.length)))),
        );
      }
    } else {
      clearTimers();
    }
  }, [isOpen, canExportSpriteSheet, documents.length]);

  useEffect(() => clearTimers, []);

  const effectiveSourceMode: ExportSourceMode =
    sourceMode === 'spritesheet' && canExportSpriteSheet ? 'spritesheet' : 'active';

  // Composite all open tabs only while modal is open in Sprite Sheet mode.
  const spriteSheetFrames = useMemo(() => {
    if (!isOpen || effectiveSourceMode !== 'spritesheet') {
      return [];
    }
    return documents.map((doc) => ({
      name: doc.name,
      buffer: compositeLayers(doc.history.present),
    }));
  }, [isOpen, effectiveSourceMode, documents]);

  const spriteSheetResult = useMemo(() => {
    if (!isOpen || effectiveSourceMode !== 'spritesheet') {
      return null;
    }
    return packSpriteSheet(spriteSheetFrames, {
      layout: sheetLayout,
      columns: sheetColumns,
      spacing: sheetSpacing,
      padding,
      trimEachFrame: trimTransparent,
    });
  }, [
    isOpen,
    effectiveSourceMode,
    spriteSheetFrames,
    sheetLayout,
    sheetColumns,
    sheetSpacing,
    padding,
    trimTransparent,
  ]);

  const exportBuffer = useMemo<PixelBuffer>(() => {
    if (!isOpen) {
      return buffer;
    }
    if (effectiveSourceMode === 'spritesheet' && spriteSheetResult) {
      return spriteSheetResult.buffer;
    }
    return trimAndPadPixelBuffer(buffer, {
      trimTransparent,
      padding,
    });
  }, [isOpen, effectiveSourceMode, spriteSheetResult, buffer, trimTransparent, padding]);

  // Keep auto-generated filename synced with active dimensions/mode unless user typed a custom name.
  useEffect(() => {
    if (!isOpen || hasEditedFilenameRef.current) {
      return;
    }
    setFilename(
      buildDefaultFilename(
        effectiveSourceMode,
        documentName,
        exportBuffer.width,
        exportBuffer.height,
        documents.length,
      ),
    );
  }, [
    isOpen,
    effectiveSourceMode,
    documentName,
    exportBuffer.width,
    exportBuffer.height,
    documents.length,
  ]);

  const isSpriteSheet = effectiveSourceMode === 'spritesheet';
  const effectiveFormat: ExportFormat =
    isSpriteSheet && format === 'ico' ? 'png' : format;
  const isJpeg = effectiveFormat === 'jpeg';
  const isIco = effectiveFormat === 'ico';
  const supportsQuality = effectiveFormat === 'webp' || effectiveFormat === 'jpeg';
  const quality = qualityPercent / 100;
  const effectiveBackground: HexColor | null =
    isJpeg || useBackground ? backgroundColor : null;

  const opaquePixelCount = useMemo(
    () => (isOpen && effectiveFormat === 'svg' ? countOpaquePixels(exportBuffer) : 0),
    [isOpen, effectiveFormat, exportBuffer],
  );

  // Compute merged SVG rectangles once and reuse across count badge, markup, and preview URL.
  const optimizedRects = useMemo(
    () => (isOpen && effectiveFormat === 'svg' ? computeOptimizedSvgRects(exportBuffer) : []),
    [isOpen, effectiveFormat, exportBuffer],
  );

  const svgMarkup = useMemo(() => {
    if (!isOpen || effectiveFormat !== 'svg') {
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
  }, [isOpen, effectiveFormat, exportBuffer, scale, effectiveBackground, optimizedRects]);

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
    effectiveFormat,
    exportBuffer,
    scale,
    effectiveBackground,
    quality,
    svgMarkup,
    icoSizes,
  ]);

  const outputWidth = exportBuffer.width * scale;
  const outputHeight = exportBuffer.height * scale;
  const wasTrimmedOrPadded =
    !isSpriteSheet &&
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
      await downloadPixelBuffer(exportBuffer, {
        format: effectiveFormat,
        scale,
        backgroundColor: effectiveBackground,
        filename,
        quality,
        icoSizes,
      });
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to export image file.',
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopySvg = async (): Promise<void> => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    try {
      await navigator.clipboard.writeText(svgMarkup);
      setCopyStatus('copied');
      copyTimerRef.current = window.setTimeout(() => {
        setCopyStatus('idle');
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      setCopyStatus('failed');
    }
  };

  const handleCopySpriteSheetJson = async (): Promise<void> => {
    if (jsonCopyTimerRef.current !== null) {
      window.clearTimeout(jsonCopyTimerRef.current);
      jsonCopyTimerRef.current = null;
    }
    try {
      await navigator.clipboard.writeText(spriteSheetJson);
      setJsonCopyStatus('copied');
      jsonCopyTimerRef.current = window.setTimeout(() => {
        setJsonCopyStatus('idle');
        jsonCopyTimerRef.current = null;
      }, 2000);
    } catch {
      setJsonCopyStatus('failed');
    }
  };

  const handleDownloadSpriteSheetJson = (): void => {
    if (!spriteSheetJson) {
      return;
    }
    const base = filename.trim().replace(/\.(png|svg|webp|jpe?g|ico|json)$/i, '') || 'sprite-sheet';
    const blob = new Blob([spriteSheetJson], { type: 'application/json;charset=utf-8' });
    triggerBlobDownload(blob, `${base}.json`);
  };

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
            {isExporting
              ? 'Exporting...'
              : isSpriteSheet
                ? `Download Sheet ${FORMAT_LABELS[effectiveFormat]}`
                : `Download ${FORMAT_LABELS[effectiveFormat]}`}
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
                aria-selected={!isSpriteSheet}
                className={`segmented-btn ${!isSpriteSheet ? 'is-active' : ''}`}
                onClick={() => handleChangeSourceMode('active')}
              >
                Active Tab
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isSpriteSheet}
                disabled={!canExportSpriteSheet}
                title={
                  canExportSpriteSheet
                    ? `Pack all ${documents.length} open canvas tabs into a single sprite sheet`
                    : 'Open 2 or more canvas tabs to export a combined sprite sheet'
                }
                className={`segmented-btn ${isSpriteSheet ? 'is-active' : ''}`}
                onClick={() => handleChangeSourceMode('spritesheet')}
              >
                Sprite Sheet ({Math.max(1, documents.length)})
              </button>
            </div>
          </div>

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

          <div className="field-group">
            <div className="panel-header">
              <span className="field-label">Crop &amp; Padding (Grid px)</span>
              <button
                type="button"
                className={`export-toggle-chip ${trimTransparent ? 'is-active' : ''}`}
                aria-pressed={trimTransparent}
                title={
                  isSpriteSheet
                    ? 'Crop transparent outer margins from every tab before packing'
                    : 'Automatically crop empty transparent borders around opaque pixels'
                }
                onClick={() => setTrimTransparent((prev) => !prev)}
              >
                {trimTransparent ? '✓ ' : ''}
                {isSpriteSheet ? 'Trim Each Frame' : 'Trim Transparent'}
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
            <div className="export-sheet-box" aria-label="Sprite Sheet Layout">
              <div className="field-group">
                <span className="field-label">Sheet Layout</span>
                <div className="export-sheet-row">
                  <div className="segmented-control" role="group" aria-label="Sheet Layout Mode">
                    <button
                      type="button"
                      className={`segmented-btn ${sheetLayout === 'strip' ? 'is-active' : ''}`}
                      aria-pressed={sheetLayout === 'strip'}
                      onClick={() => setSheetLayout('strip')}
                    >
                      Strip
                    </button>
                    <button
                      type="button"
                      className={`segmented-btn ${sheetLayout === 'grid' ? 'is-active' : ''}`}
                      aria-pressed={sheetLayout === 'grid'}
                      onClick={() => setSheetLayout('grid')}
                    >
                      Grid
                    </button>
                  </div>

                  {sheetLayout === 'grid' && (
                    <label className="export-cols-control">
                      <span className="field-label">Cols</span>
                      <input
                        type="number"
                        className="field-input export-cols-input"
                        min={1}
                        max={Math.max(1, documents.length)}
                        value={sheetColumns}
                        aria-label="Sprite Sheet Columns"
                        onChange={(event) => {
                          const parsed = Number.parseInt(event.target.value, 10);
                          if (Number.isFinite(parsed)) {
                            setSheetColumns(
                              Math.max(1, Math.min(documents.length, parsed)),
                            );
                          }
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>

              <div className="field-group">
                <span className="field-label">Cell Spacing</span>
                <div className="scale-grid" role="group" aria-label="Sprite Sheet Spacing">
                  {SPACING_CHOICES.map((gap) => (
                    <button
                      key={gap}
                      type="button"
                      className={`preset-btn ${sheetSpacing === gap ? 'is-active' : ''}`}
                      aria-pressed={sheetSpacing === gap}
                      onClick={() => setSheetSpacing(gap)}
                    >
                      {gap}px
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {isIco ? (
            <div className="field-group">
              <span className="field-label">Embedded ICO Sizes (Multi-Size Favicon)</span>
              <div className="scale-grid" role="group" aria-label="ICO Sizes">
                {ICO_SIZE_CHOICES.map((size) => {
                  const isChecked = icoSizes.includes(size);
                  return (
                    <button
                      key={size}
                      type="button"
                      className={`preset-btn ${isChecked ? 'is-active' : ''}`}
                      aria-pressed={isChecked}
                      onClick={() => handleToggleIcoSize(size)}
                    >
                      {size}px
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="field-group">
              <span className="field-label">Scale Multiplier</span>
              <div className="scale-grid" role="group" aria-label="Export Scale">
                {EXPORT_SCALES.map((optionScale) => (
                  <button
                    key={optionScale}
                    type="button"
                    className={`preset-btn ${scale === optionScale ? 'is-active' : ''}`}
                    aria-pressed={scale === optionScale}
                    onClick={() => setScale(optionScale)}
                  >
                    {optionScale}x
                  </button>
                ))}
              </div>
            </div>
          )}

          {supportsQuality && (
            <label className="field-group">
              <div className="panel-header">
                <span className="field-label">Compression Quality</span>
                <span className="panel-badge">{qualityPercent}%</span>
              </div>
              <input
                type="range"
                className="range-slider"
                min={50}
                max={100}
                step={2}
                value={qualityPercent}
                aria-label="Export Compression Quality"
                onChange={(event) => setQualityPercent(Number(event.target.value))}
              />
            </label>
          )}

          <div className="field-group">
            <span className="field-label">Background</span>
            {isJpeg ? (
              <div className="bg-toggle-row">
                <input
                  type="color"
                  value={backgroundColor}
                  aria-label="JPEG Background Color"
                  onChange={(event) =>
                    setBackgroundColor(event.target.value.toLowerCase() as HexColor)
                  }
                />
                <span className="field-label">
                  Solid ({backgroundColor.toUpperCase()}) · JPEG has no transparency
                </span>
              </div>
            ) : (
              <div className="bg-toggle-row">
                <div
                  className="segmented-control"
                  role="group"
                  aria-label="Background Mode"
                >
                  <button
                    type="button"
                    className={`segmented-btn ${!useBackground ? 'is-active' : ''}`}
                    aria-pressed={!useBackground}
                    onClick={() => setUseBackground(false)}
                  >
                    Transparent
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${useBackground ? 'is-active' : ''}`}
                    aria-pressed={useBackground}
                    onClick={() => setUseBackground(true)}
                  >
                    Solid Color
                  </button>
                </div>

                {useBackground && (
                  <input
                    type="color"
                    value={backgroundColor}
                    aria-label="Export Background Color"
                    onChange={(event) =>
                      setBackgroundColor(event.target.value.toLowerCase() as HexColor)
                    }
                  />
                )}
              </div>
            )}
          </div>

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

          <div className="export-meta-box">
            <div className="export-meta-row">
              <span>{isSpriteSheet ? 'Sheet Grid' : 'Grid Size'}</span>
              <span className="status-mono">
                {exportBuffer.width}x{exportBuffer.height}
                {wasTrimmedOrPadded ? ` (from ${buffer.width}x${buffer.height})` : ''}
              </span>
            </div>
            {isSpriteSheet && spriteSheetResult && (
              <div className="export-meta-row">
                <span>Cells</span>
                <span className="status-mono">
                  {spriteSheetResult.frames.length} frames · {spriteSheetResult.columns}x
                  {spriteSheetResult.rows} ({spriteSheetResult.cellWidth}x
                  {spriteSheetResult.cellHeight})
                </span>
              </div>
            )}
            <div className="export-meta-row">
              <span>{isIco ? 'ICO Frames' : 'Output Resolution'}</span>
              <span className="status-mono">
                {isIco
                  ? icoSizes.map((size) => `${size}px`).join(', ')
                  : `${outputWidth}x${outputHeight} px`}
              </span>
            </div>
            {effectiveFormat === 'svg' && (
              <div className="export-meta-row">
                <span>Merged SVG Rects</span>
                <span className="status-mono">
                  {optimizedRects.length} / {opaquePixelCount} px
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="modal-preview-panel">
          <span className="field-label">
            {isSpriteSheet
              ? `Sprite Sheet ${FORMAT_LABELS[effectiveFormat]} Preview`
              : effectiveFormat === 'svg'
                ? 'Optimized SVG Preview'
                : effectiveFormat === 'ico'
                  ? 'Favicon Square Preview'
                  : `${FORMAT_LABELS[effectiveFormat]} Preview`}
          </span>
          <div className="export-preview-stage">
            <img
              src={previewUrl}
              alt={`${FORMAT_LABELS[effectiveFormat]} export preview`}
              className="export-preview-img"
            />
          </div>

          {isSpriteSheet && spriteSheetJson && (
            <div className="export-json-bar">
              <span className="field-label">Frame Metadata (JSON)</span>
              <div className="export-json-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    void handleCopySpriteSheetJson();
                  }}
                >
                  {jsonCopyStatus === 'copied'
                    ? 'Copied!'
                    : jsonCopyStatus === 'failed'
                      ? 'Failed'
                      : 'Copy JSON'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleDownloadSpriteSheetJson}
                >
                  Download JSON
                </button>
              </div>
            </div>
          )}

          {effectiveFormat === 'svg' && (
            <>
              <div className="panel-header">
                <span className="field-label">SVG Markup</span>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    void handleCopySvg();
                  }}
                >
                  {copyStatus === 'copied'
                    ? 'Copied!'
                    : copyStatus === 'failed'
                      ? 'Copy Failed'
                      : 'Copy SVG'}
                </button>
              </div>
              <pre className="svg-code-preview">{svgMarkup}</pre>
            </>
          )}
        </div>
      </div>

      {errorMessage && (
        <p className="validation-error" role="alert">
          {errorMessage}
        </p>
      )}
    </Modal>
  );
}
