import { useEffect, useMemo, useState } from 'react';
import {
  computeOptimizedSvgRects,
  downloadPixelBuffer,
  exportBufferToPngDataUrl,
  exportBufferToSvgDataUrl,
  exportBufferToSvgString,
} from '../engine/exporters';
import type { ExportFormat, HexColor, PixelBuffer } from '../types';

export interface ExportModalProps {
  isOpen: boolean;
  buffer: PixelBuffer;
  onClose: () => void;
}

const EXPORT_SCALES: readonly number[] = [1, 4, 8, 16];

/**
 * Modal dialog for previewing and downloading crisp PNG (1x/4x/8x/16x)
 * and optimized SVG (contiguous same-color `<rect>` merging) exports.
 */
export function ExportModal({ isOpen, buffer, onClose }: ExportModalProps) {
  const [format, setFormat] = useState<ExportFormat>('png');
  const [scale, setScale] = useState<number>(8);
  const [useBackground, setUseBackground] = useState<boolean>(false);
  const [backgroundColor, setBackgroundColor] = useState<HexColor>('#ffffff');
  const [filename, setFilename] = useState<string>(
    `pixel-art-${buffer.width}x${buffer.height}`,
  );
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setFilename(`pixel-art-${buffer.width}x${buffer.height}`);
      setCopyStatus('idle');
      setErrorMessage(null);
    }
  }, [isOpen, buffer.width, buffer.height]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const effectiveBackground: HexColor | null = useBackground ? backgroundColor : null;

  const opaquePixelCount = useMemo(() => {
    if (!isOpen) {
      return 0;
    }
    let count = 0;
    for (const pixel of buffer.pixels) {
      if (pixel !== null) {
        count += 1;
      }
    }
    return count;
  }, [isOpen, buffer]);

  const optimizedRectCount = useMemo(() => {
    if (!isOpen) {
      return 0;
    }
    return computeOptimizedSvgRects(buffer).length;
  }, [isOpen, buffer]);

  const svgMarkup = useMemo(() => {
    if (!isOpen || format !== 'svg') {
      return '';
    }
    return exportBufferToSvgString(buffer, {
      scale,
      backgroundColor: effectiveBackground,
    });
  }, [isOpen, format, buffer, scale, effectiveBackground]);

  const previewUrl = useMemo(() => {
    if (!isOpen) {
      return '';
    }
    if (format === 'svg') {
      return exportBufferToSvgDataUrl(buffer, {
        scale,
        backgroundColor: effectiveBackground,
      });
    }
    return exportBufferToPngDataUrl(buffer, {
      scale,
      backgroundColor: effectiveBackground,
    });
  }, [isOpen, format, buffer, scale, effectiveBackground]);

  if (!isOpen) {
    return null;
  }

  const outputWidth = buffer.width * scale;
  const outputHeight = buffer.height * scale;

  const handleDownload = async (): Promise<void> => {
    setIsExporting(true);
    setErrorMessage(null);
    try {
      await downloadPixelBuffer(buffer, {
        format,
        scale,
        backgroundColor: effectiveBackground,
        filename,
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
    try {
      await navigator.clipboard.writeText(svgMarkup);
      setCopyStatus('copied');
      setTimeout(() => setCopyStatus('idle'), 2000);
    } catch {
      setCopyStatus('failed');
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-modal-title"
      >
        <div className="modal-header">
          <h2 id="export-modal-title" className="modal-title">
            Export Artwork
          </h2>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Close Export Dialog"
            onClick={onClose}
          >
            x
          </button>
        </div>

        <div className="modal-grid">
          <div className="modal-controls">
            <div className="field-group">
              <span className="field-label">Format</span>
              <div className="segmented-control" role="tablist" aria-label="Export Format">
                <button
                  type="button"
                  role="tab"
                  aria-selected={format === 'png'}
                  className={`segmented-btn ${format === 'png' ? 'is-active' : ''}`}
                  onClick={() => setFormat('png')}
                >
                  PNG (Raster)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={format === 'svg'}
                  className={`segmented-btn ${format === 'svg' ? 'is-active' : ''}`}
                  onClick={() => setFormat('svg')}
                >
                  SVG (Vector)
                </button>
              </div>
            </div>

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

            <div className="field-group">
              <span className="field-label">Background</span>
              <div className="bg-toggle-row">
                <div className="segmented-control" role="group" aria-label="Background Mode">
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
                <span>Output Resolution</span>
                <span className="status-mono">
                  {outputWidth}x{outputHeight} px
                </span>
              </div>
              {format === 'svg' && (
                <div className="export-meta-row">
                  <span>Merged SVG Rects</span>
                  <span className="status-mono">
                    {optimizedRectCount} / {opaquePixelCount} px
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="modal-preview-panel">
            <span className="field-label">
              {format === 'png' ? 'PNG Preview' : 'Optimized SVG Preview'}
            </span>
            <div className="export-preview-stage">
              <img
                src={previewUrl}
                alt={`${format.toUpperCase()} export preview`}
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

        <div className="modal-footer">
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
              : `Download ${format.toUpperCase()}`}
          </button>
        </div>
      </div>
    </div>
  );
}
