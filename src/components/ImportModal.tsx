import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { exportBufferToPngDataUrl } from '../engine/exporters';
import {
  computeProportionalGridSize,
  countUniqueBufferColors,
  importImageToPixelBuffer,
  loadImageElementFromFile,
} from '../engine/imageImporter';
import type {
  ColorLimitOption,
  GridDimensions,
  ImageFitMode,
  ImageSamplingMode,
  PixelBuffer,
} from '../types';
import { MAX_GRID_SIZE, MIN_GRID_SIZE } from '../types';

export interface ImportModalProps {
  isOpen: boolean;
  currentDimensions: GridDimensions;
  onClose: () => void;
  onImport: (buffer: PixelBuffer) => void;
}

interface LoadedSourceImage {
  element: HTMLImageElement;
  filename: string;
  width: number;
  height: number;
}

const IMPORT_SIZE_PRESETS: readonly number[] = [16, 32, 64, 100];

const COLOR_LIMIT_OPTIONS: readonly { value: ColorLimitOption; label: string }[] = [
  { value: 0, label: 'Original' },
  { value: 32, label: '32' },
  { value: 16, label: '16' },
  { value: 8, label: '8' },
];

const FIT_MODE_OPTIONS: readonly { value: ImageFitMode; label: string }[] = [
  { value: 'contain', label: 'Contain' },
  { value: 'cover', label: 'Cover' },
  { value: 'stretch', label: 'Stretch' },
];

const SAMPLING_MODE_OPTIONS: readonly { value: ImageSamplingMode; label: string }[] = [
  { value: 'smooth', label: 'Smooth' },
  { value: 'nearest', label: 'Nearest' },
];

/**
 * Modal dialog for uploading an external image (PNG, JPG, WebP, GIF, SVG, BMP),
 * configuring pixel-art downsampling & color quantization, previewing the result,
 * and importing it into the editor canvas.
 */
export function ImportModal({
  isOpen,
  currentDimensions,
  onClose,
  onImport,
}: ImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [sourceImage, setSourceImage] = useState<LoadedSourceImage | null>(null);
  const [widthInput, setWidthInput] = useState<string>(String(currentDimensions.width));
  const [heightInput, setHeightInput] = useState<string>(String(currentDimensions.height));
  const [fitMode, setFitMode] = useState<ImageFitMode>('contain');
  const [samplingMode, setSamplingMode] = useState<ImageSamplingMode>('smooth');
  const [maxColors, setMaxColors] = useState<ColorLimitOption>(32);
  const [alphaThreshold, setAlphaThreshold] = useState<number>(128);
  const [isDraggingOver, setIsDraggingOver] = useState<boolean>(false);
  const [isLoadingFile, setIsLoadingFile] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setWidthInput(String(currentDimensions.width));
      setHeightInput(String(currentDimensions.height));
      setErrorMessage(null);
      setIsDraggingOver(false);
    }
  }, [isOpen, currentDimensions.width, currentDimensions.height]);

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

  const parsedDimensions = useMemo((): GridDimensions | null => {
    const parsedWidth = Number(widthInput.trim());
    const parsedHeight = Number(heightInput.trim());

    if (
      !Number.isInteger(parsedWidth) ||
      !Number.isInteger(parsedHeight) ||
      parsedWidth < MIN_GRID_SIZE ||
      parsedWidth > MAX_GRID_SIZE ||
      parsedHeight < MIN_GRID_SIZE ||
      parsedHeight > MAX_GRID_SIZE
    ) {
      return null;
    }

    return { width: parsedWidth, height: parsedHeight };
  }, [widthInput, heightInput]);

  const previewBuffer = useMemo((): PixelBuffer | null => {
    if (!isOpen || !sourceImage || !parsedDimensions) {
      return null;
    }

    try {
      return importImageToPixelBuffer(
        sourceImage.element,
        sourceImage.width,
        sourceImage.height,
        {
          width: parsedDimensions.width,
          height: parsedDimensions.height,
          fitMode,
          samplingMode,
          alphaThreshold,
          maxColors,
        },
      );
    } catch {
      return null;
    }
  }, [
    isOpen,
    sourceImage,
    parsedDimensions,
    fitMode,
    samplingMode,
    alphaThreshold,
    maxColors,
  ]);

  const previewUrl = useMemo((): string => {
    if (!previewBuffer) {
      return '';
    }
    const longestSide = Math.max(previewBuffer.width, previewBuffer.height);
    const previewScale = Math.max(2, Math.floor(240 / longestSide));
    return exportBufferToPngDataUrl(previewBuffer, {
      scale: previewScale,
      backgroundColor: null,
    });
  }, [previewBuffer]);

  const uniqueColorCount = useMemo(
    () => (previewBuffer ? countUniqueBufferColors(previewBuffer) : 0),
    [previewBuffer],
  );

  const opaquePixelCount = useMemo(() => {
    if (!previewBuffer) {
      return 0;
    }
    let count = 0;
    for (const pixel of previewBuffer.pixels) {
      if (pixel !== null) {
        count += 1;
      }
    }
    return count;
  }, [previewBuffer]);

  if (!isOpen) {
    return null;
  }

  const handleLoadFile = async (file: File): Promise<void> => {
    setIsLoadingFile(true);
    setErrorMessage(null);

    try {
      const element = await loadImageElementFromFile(file);
      const nextLoaded: LoadedSourceImage = {
        element,
        filename: file.name,
        width: element.naturalWidth,
        height: element.naturalHeight,
      };
      setSourceImage(nextLoaded);

      // Default to nearest sampling if the source image is already small pixel art.
      if (element.naturalWidth <= MAX_GRID_SIZE && element.naturalHeight <= MAX_GRID_SIZE) {
        setSamplingMode('nearest');
      } else {
        setSamplingMode('smooth');
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load the selected image.',
      );
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const selectedFile = event.target.files?.[0];
    event.target.value = '';
    if (selectedFile) {
      void handleLoadFile(selectedFile);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setIsDraggingOver(false);
    const droppedFile = event.dataTransfer.files?.[0];
    if (droppedFile) {
      void handleLoadFile(droppedFile);
    }
  };

  const handleApplyPreset = (size: number): void => {
    setWidthInput(String(size));
    setHeightInput(String(size));
  };

  const handleMatchSourceRatio = (): void => {
    if (!sourceImage) {
      return;
    }
    const maxSide = parsedDimensions
      ? Math.max(parsedDimensions.width, parsedDimensions.height)
      : Math.max(currentDimensions.width, currentDimensions.height);
    const matched = computeProportionalGridSize(
      sourceImage.width,
      sourceImage.height,
      maxSide,
    );
    setWidthInput(String(matched.width));
    setHeightInput(String(matched.height));
  };

  const handleConfirmImport = (): void => {
    if (!previewBuffer) {
      return;
    }
    onImport(previewBuffer);
    onClose();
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
        className="modal-card modal-card-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-modal-title"
      >
        <div className="modal-header">
          <h2 id="import-modal-title" className="modal-title">
            Import Image to Pixel Art
          </h2>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Close Import Dialog"
            onClick={onClose}
          >
            x
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/bmp"
          className="visually-hidden"
          onChange={handleFileInputChange}
        />

        {!sourceImage ? (
          <div
            className={`import-dropzone ${isDraggingOver ? 'is-dragging' : ''}`}
            role="button"
            tabIndex={0}
            aria-label="Upload or drop an image file"
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDraggingOver(true);
            }}
            onDragLeave={() => setIsDraggingOver(false)}
            onDrop={handleDrop}
          >
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
            <p className="import-dropzone-title">
              {isLoadingFile
                ? 'Loading image...'
                : 'Click to choose an image or drag and drop here'}
            </p>
            <p className="import-dropzone-hint">
              Supports PNG, JPG, WebP, GIF, SVG, and BMP from any source
            </p>
          </div>
        ) : (
          <div className="modal-grid">
            <div className="modal-controls">
              <div className="import-source-bar">
                <div className="import-source-info">
                  <span className="import-source-name" title={sourceImage.filename}>
                    {sourceImage.filename}
                  </span>
                  <span className="field-label">
                    Source: {sourceImage.width}x{sourceImage.height} px
                  </span>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Change File
                </button>
              </div>

              <div className="field-group">
                <div className="panel-header">
                  <span className="field-label">Target Grid Size (8-100)</span>
                  <button
                    type="button"
                    className="link-action-btn"
                    title="Adjust target dimensions to match the source image aspect ratio"
                    onClick={handleMatchSourceRatio}
                  >
                    Match Ratio
                  </button>
                </div>
                <div className="scale-grid" role="group" aria-label="Target Grid Presets">
                  {IMPORT_SIZE_PRESETS.map((preset) => {
                    const isActive =
                      parsedDimensions?.width === preset &&
                      parsedDimensions?.height === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        className={`preset-btn ${isActive ? 'is-active' : ''}`}
                        aria-pressed={isActive}
                        onClick={() => handleApplyPreset(preset)}
                      >
                        {preset}x{preset}
                      </button>
                    );
                  })}
                </div>
                <div className="size-inputs-row">
                  <label className="field-group">
                    <span className="field-label">Width</span>
                    <input
                      type="number"
                      className="field-input"
                      min={MIN_GRID_SIZE}
                      max={MAX_GRID_SIZE}
                      step={1}
                      value={widthInput}
                      aria-label="Import Target Width"
                      onChange={(event) => setWidthInput(event.target.value)}
                    />
                  </label>
                  <span className="size-times" aria-hidden="true">
                    x
                  </span>
                  <label className="field-group">
                    <span className="field-label">Height</span>
                    <input
                      type="number"
                      className="field-input"
                      min={MIN_GRID_SIZE}
                      max={MAX_GRID_SIZE}
                      step={1}
                      value={heightInput}
                      aria-label="Import Target Height"
                      onChange={(event) => setHeightInput(event.target.value)}
                    />
                  </label>
                </div>
                {!parsedDimensions && (
                  <p className="validation-error" role="alert">
                    Width and height must be whole numbers between {MIN_GRID_SIZE} and{' '}
                    {MAX_GRID_SIZE}.
                  </p>
                )}
              </div>

              <div className="field-group">
                <span className="field-label">Fit Mode</span>
                <div className="segmented-control" role="group" aria-label="Image Fit Mode">
                  {FIT_MODE_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={`segmented-btn ${fitMode === option.value ? 'is-active' : ''}`}
                      aria-pressed={fitMode === option.value}
                      onClick={() => setFitMode(option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field-group">
                <span className="field-label">Downsampling Filter</span>
                <div className="segmented-control" role="group" aria-label="Sampling Mode">
                  {SAMPLING_MODE_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={`segmented-btn ${samplingMode === option.value ? 'is-active' : ''}`}
                      aria-pressed={samplingMode === option.value}
                      onClick={() => setSamplingMode(option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field-group">
                <span className="field-label">Max Colors (Palette Quantization)</span>
                <div className="scale-grid" role="group" aria-label="Max Colors">
                  {COLOR_LIMIT_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={`preset-btn ${maxColors === option.value ? 'is-active' : ''}`}
                      aria-pressed={maxColors === option.value}
                      onClick={() => setMaxColors(option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="field-group">
                <div className="panel-header">
                  <span className="field-label">Transparency Threshold</span>
                  <span className="panel-badge">{alphaThreshold}</span>
                </div>
                <input
                  type="range"
                  className="range-slider"
                  min={1}
                  max={255}
                  step={1}
                  value={alphaThreshold}
                  aria-label="Transparency Alpha Threshold"
                  onChange={(event) => setAlphaThreshold(Number(event.target.value))}
                />
              </label>
            </div>

            <div className="modal-preview-panel">
              <span className="field-label">Pixel Art Preview</span>
              <div
                className="export-preview-stage"
                onDragOver={(event) => {
                  event.preventDefault();
                  setIsDraggingOver(true);
                }}
                onDragLeave={() => setIsDraggingOver(false)}
                onDrop={handleDrop}
              >
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Pixelated import preview"
                    className="export-preview-img"
                  />
                ) : (
                  <span className="field-label">Enter valid grid dimensions to preview</span>
                )}
              </div>

              <div className="export-meta-box">
                <div className="export-meta-row">
                  <span>Result Grid</span>
                  <span className="status-mono">
                    {previewBuffer
                      ? `${previewBuffer.width}x${previewBuffer.height}`
                      : '--'}
                  </span>
                </div>
                <div className="export-meta-row">
                  <span>Unique Colors</span>
                  <span className="status-mono">{uniqueColorCount}</span>
                </div>
                <div className="export-meta-row">
                  <span>Opaque Pixels</span>
                  <span className="status-mono">
                    {previewBuffer
                      ? `${opaquePixelCount} / ${previewBuffer.width * previewBuffer.height}`
                      : '--'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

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
            disabled={!previewBuffer}
            onClick={handleConfirmImport}
          >
            Import to Canvas
          </button>
        </div>
      </div>
    </div>
  );
}
