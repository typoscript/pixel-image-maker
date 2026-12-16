import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { exportBufferToPngDataUrl } from '../engine/exporters';
import {
  computeProportionalGridSize,
  countUniqueBufferColors,
  importImageToPixelBuffer,
  loadImageElementFromFile,
} from '../engine/imageImporter';
import { countOpaquePixels, parseGridDimensions } from '../engine/pixelBuffer';
import type {
  ColorLimitOption,
  GridDimensions,
  ImageFitMode,
  ImageSamplingMode,
  ImportDestination,
  PixelBuffer,
} from '../types';
import { MAX_GRID_SIZE } from '../types';
import { Modal } from './Modal';
import { ImportControlsPanel } from './import/ImportControlsPanel';
import { ImportDropzone } from './import/ImportDropzone';
import { ImportPreviewPanel } from './import/ImportPreviewPanel';

export interface ImportModalProps {
  isOpen: boolean;
  currentDimensions: GridDimensions;
  onClose: () => void;
  onImport: (
    buffer: PixelBuffer,
    destination: ImportDestination,
    sourceFilename: string,
  ) => void;
}

interface LoadedSourceImage {
  element: HTMLImageElement;
  filename: string;
  width: number;
  height: number;
}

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
  const [destination, setDestination] = useState<ImportDestination>('new-layer');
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

  const parsedDimensions = useMemo(
    () => parseGridDimensions(widthInput, heightInput),
    [widthInput, heightInput],
  );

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

  const opaquePixelCount = useMemo(
    () => (previewBuffer ? countOpaquePixels(previewBuffer) : 0),
    [previewBuffer],
  );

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

  const handleDragOver = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setIsDraggingOver(true);
  };

  const handleDragLeave = (): void => {
    setIsDraggingOver(false);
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
    if (!previewBuffer || !sourceImage) {
      return;
    }
    onImport(previewBuffer, destination, sourceImage.filename);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      title="Import Image to Pixel Art"
      titleId="import-modal-title"
      closeLabel="Close Import Dialog"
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
            disabled={!previewBuffer}
            onClick={handleConfirmImport}
          >
            Import to Canvas
          </button>
        </>
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/bmp,image/x-icon,image/vnd.microsoft.icon,image/avif,.ico,.avif"
        className="visually-hidden"
        onChange={handleFileInputChange}
      />

      {!sourceImage ? (
        <ImportDropzone
          isDraggingOver={isDraggingOver}
          isLoadingFile={isLoadingFile}
          onBrowseFiles={() => fileInputRef.current?.click()}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        />
      ) : (
        <div className="modal-grid">
          <ImportControlsPanel
            sourceFilename={sourceImage.filename}
            sourceWidth={sourceImage.width}
            sourceHeight={sourceImage.height}
            destination={destination}
            widthInput={widthInput}
            heightInput={heightInput}
            parsedDimensions={parsedDimensions}
            fitMode={fitMode}
            samplingMode={samplingMode}
            maxColors={maxColors}
            alphaThreshold={alphaThreshold}
            onChangeFile={() => fileInputRef.current?.click()}
            onChangeDestination={setDestination}
            onApplyPreset={handleApplyPreset}
            onMatchSourceRatio={handleMatchSourceRatio}
            onChangeWidthInput={setWidthInput}
            onChangeHeightInput={setHeightInput}
            onChangeFitMode={setFitMode}
            onChangeSamplingMode={setSamplingMode}
            onChangeMaxColors={setMaxColors}
            onChangeAlphaThreshold={setAlphaThreshold}
          />

          <ImportPreviewPanel
            previewUrl={previewUrl}
            previewBuffer={previewBuffer}
            uniqueColorCount={uniqueColorCount}
            opaquePixelCount={opaquePixelCount}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          />
        </div>
      )}

      {errorMessage && (
        <p className="validation-error" role="alert">
          {errorMessage}
        </p>
      )}
    </Modal>
  );
}
