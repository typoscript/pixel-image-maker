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
} from '../engine/exporters';
import { countOpaquePixels } from '../engine/pixelBuffer';
import type { ExportFormat, HexColor, PixelBuffer } from '../types';
import { Modal } from './Modal';

export interface ExportModalProps {
  isOpen: boolean;
  buffer: PixelBuffer;
  documentName?: string;
  onClose: () => void;
}

const EXPORT_FORMAT_OPTIONS: readonly { value: ExportFormat; label: string }[] = [
  { value: 'png', label: 'PNG' },
  { value: 'svg', label: 'SVG' },
  { value: 'webp', label: 'WebP' },
  { value: 'jpeg', label: 'JPG' },
  { value: 'ico', label: 'ICO' },
];

const EXPORT_SCALES: readonly number[] = [1, 4, 8, 16];
const ICO_SIZE_CHOICES: readonly number[] = [16, 32, 48, 64];

const FORMAT_LABELS: Record<ExportFormat, string> = {
  png: 'PNG',
  svg: 'SVG',
  webp: 'WebP',
  jpeg: 'JPG',
  ico: 'ICO',
};

function buildDefaultFilename(
  documentName: string | undefined,
  width: number,
  height: number,
): string {
  const sanitized = (documentName ?? 'pixel-art')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = sanitized || 'pixel-art';
  return `${base}-${width}x${height}`;
}

/**
 * Modal dialog for previewing and downloading crisp PNG, optimized SVG,
 * WebP, JPG, and multi-size ICO (Favicon) exports.
 */
export function ExportModal({
  isOpen,
  buffer,
  documentName,
  onClose,
}: ExportModalProps) {
  const copyTimerRef = useRef<number | null>(null);

  const [format, setFormat] = useState<ExportFormat>('png');
  const [scale, setScale] = useState<number>(8);
  const [qualityPercent, setQualityPercent] = useState<number>(92);
  const [icoSizes, setIcoSizes] = useState<number[]>([...DEFAULT_ICO_SIZES]);
  const [useBackground, setUseBackground] = useState<boolean>(false);
  const [backgroundColor, setBackgroundColor] = useState<HexColor>('#ffffff');
  const [filename, setFilename] = useState<string>(() =>
    buildDefaultFilename(documentName, buffer.width, buffer.height),
  );
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const clearCopyTimer = (): void => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (isOpen) {
      setFilename(buildDefaultFilename(documentName, buffer.width, buffer.height));
      setCopyStatus('idle');
      setErrorMessage(null);
    } else {
      clearCopyTimer();
    }
  }, [isOpen, documentName, buffer.width, buffer.height]);

  useEffect(() => clearCopyTimer, []);

  const isJpeg = format === 'jpeg';
  const isIco = format === 'ico';
  const supportsQuality = format === 'webp' || format === 'jpeg';
  const quality = qualityPercent / 100;
  const effectiveBackground: HexColor | null =
    isJpeg || useBackground ? backgroundColor : null;

  const opaquePixelCount = useMemo(
    () => (isOpen && format === 'svg' ? countOpaquePixels(buffer) : 0),
    [isOpen, format, buffer],
  );

  // Compute merged SVG rectangles once and reuse across count badge, markup, and preview URL.
  const optimizedRects = useMemo(
    () => (isOpen && format === 'svg' ? computeOptimizedSvgRects(buffer) : []),
    [isOpen, format, buffer],
  );

  const svgMarkup = useMemo(() => {
    if (!isOpen || format !== 'svg') {
      return '';
    }
    return exportBufferToSvgString(
      buffer,
      {
        scale,
        backgroundColor: effectiveBackground,
      },
      optimizedRects,
    );
  }, [isOpen, format, buffer, scale, effectiveBackground, optimizedRects]);

  const previewUrl = useMemo(() => {
    if (!isOpen) {
      return '';
    }
    switch (format) {
      case 'svg':
        return svgStringToDataUrl(svgMarkup);
      case 'png':
        return exportBufferToPngDataUrl(buffer, {
          scale,
          backgroundColor: effectiveBackground,
        });
      case 'webp':
        return exportBufferToWebpDataUrl(buffer, {
          scale,
          backgroundColor: effectiveBackground,
          quality,
        });
      case 'jpeg':
        return exportBufferToJpegDataUrl(buffer, {
          scale,
          backgroundColor: effectiveBackground,
          quality,
        });
      case 'ico': {
        const largestIcoSize = icoSizes[icoSizes.length - 1] ?? 48;
        return exportBufferToIcoPreviewDataUrl(
          buffer,
          Math.max(largestIcoSize, 64),
          effectiveBackground,
        );
      }
    }
  }, [isOpen, format, buffer, scale, effectiveBackground, quality, svgMarkup, icoSizes]);

  const outputWidth = buffer.width * scale;
  const outputHeight = buffer.height * scale;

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
      await downloadPixelBuffer(buffer, {
        format,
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
    clearCopyTimer();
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
            {isExporting ? 'Exporting...' : `Download ${FORMAT_LABELS[format]}`}
          </button>
        </>
      }
    >
      <div className="modal-grid">
        <div className="modal-controls">
          <div className="field-group">
            <span className="field-label">Format</span>
            <div className="segmented-control" role="tablist" aria-label="Export Format">
              {EXPORT_FORMAT_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="tab"
                  aria-selected={format === option.value}
                  className={`segmented-btn ${format === option.value ? 'is-active' : ''}`}
                  onClick={() => setFormat(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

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
              onChange={(event) => setFilename(event.target.value)}
            />
          </label>

          <div className="export-meta-box">
            <div className="export-meta-row">
              <span>Grid Size</span>
              <span className="status-mono">
                {buffer.width}x{buffer.height}
              </span>
            </div>
            <div className="export-meta-row">
              <span>{isIco ? 'ICO Frames' : 'Output Resolution'}</span>
              <span className="status-mono">
                {isIco
                  ? icoSizes.map((size) => `${size}px`).join(', ')
                  : `${outputWidth}x${outputHeight} px`}
              </span>
            </div>
            {format === 'svg' && (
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
            {format === 'svg'
              ? 'Optimized SVG Preview'
              : format === 'ico'
                ? 'Favicon Square Preview'
                : `${FORMAT_LABELS[format]} Preview`}
          </span>
          <div className="export-preview-stage">
            <img
              src={previewUrl}
              alt={`${FORMAT_LABELS[format]} export preview`}
              className="export-preview-img"
            />
          </div>

          {format === 'svg' && (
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
