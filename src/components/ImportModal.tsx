import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { exportBufferToPngDataUrl } from '../engine/exporters';
import {
  convertDecodedGifFrameToPixelBuffer,
  tryDecodeGifFile,
} from '../engine/gifImporter';
import type { DecodedGifAnimation } from '../engine/gifImporter';
import {
  computeProportionalGridSize,
  countUniqueBufferColors,
  importImageToPixelBuffer,
  loadImageElementFromFile,
} from '../engine/imageImporter';
import {
  clampGridSize,
  countOpaquePixels,
  parseGridDimensions,
} from '../engine/pixelBuffer';
import {
  computeSpriteSheetSlices,
  renderSpriteSheetGridPreviewDataUrl,
  sliceImageToPixelBuffers,
  suggestSpriteSheetGrid,
} from '../engine/spriteSheetImporter';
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
import type { ImportModalMode } from './import/ImportControlsPanel';
import { ImportDropzone } from './import/ImportDropzone';
import { ImportPreviewPanel } from './import/ImportPreviewPanel';
import type { SheetPreviewView } from './import/ImportPreviewPanel';

export interface ImportModalProps {
  isOpen: boolean;
  currentDimensions: GridDimensions;
  onClose: () => void;
  onImport: (
    buffer: PixelBuffer,
    destination: ImportDestination,
    sourceFilename: string,
  ) => void;
  onImportFrames?: (
    frames: readonly PixelBuffer[],
    sourceFilename: string,
    detectedFps?: number,
    frameDurationsMs?: readonly (number | undefined)[],
  ) => void;
}

interface LoadedSourceImage {
  element: HTMLImageElement;
  filename: string;
  width: number;
  height: number;
  gifAnimation: DecodedGifAnimation | null;
}

/**
 * Modal dialog for uploading external images, Sprite Sheets, or Animated GIFs,
 * configuring pixel-art downsampling, slicing, and color quantization, previewing
 * results live, and importing single images or multi-frame animations into the workspace.
 */
export function ImportModal({
  isOpen,
  currentDimensions,
  onClose,
  onImport,
  onImportFrames,
}: ImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [sourceImage, setSourceImage] = useState<LoadedSourceImage | null>(null);
  const [importMode, setImportMode] = useState<ImportModalMode>('single');
  const [sliceColumns, setSliceColumns] = useState<number>(2);
  const [sliceRows, setSliceRows] = useState<number>(1);
  const [sliceSpacing, setSliceSpacing] = useState<number>(0);
  const [sliceMargin, setSliceMargin] = useState<number>(0);
  const [skipEmptyFrames, setSkipEmptyFrames] = useState<boolean>(true);
  const [sheetPreviewView, setSheetPreviewView] = useState<SheetPreviewView>('grid');
  const [activeFrameIndex, setActiveFrameIndex] = useState<number>(0);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(true);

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

  const sheetLayout = useMemo(() => {
    if (!sourceImage) {
      return { slices: [], cellWidth: 0, cellHeight: 0, totalCells: 0, truncated: false };
    }
    return computeSpriteSheetSlices(sourceImage.width, sourceImage.height, {
      columns: sliceColumns,
      rows: sliceRows,
      spacing: sliceSpacing,
      margin: sliceMargin,
    });
  }, [sourceImage, sliceColumns, sliceRows, sliceSpacing, sliceMargin]);

  const singlePreviewBuffer = useMemo((): PixelBuffer | null => {
    if (!isOpen || !sourceImage || !parsedDimensions || importMode !== 'single') {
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
    importMode,
    fitMode,
    samplingMode,
    alphaThreshold,
    maxColors,
  ]);

  const slicedSheetResult = useMemo(() => {
    if (!isOpen || !sourceImage || !parsedDimensions || importMode !== 'sprite-sheet') {
      return { frames: [] as PixelBuffer[], totalCells: 0, skippedEmptyCount: 0, truncated: false };
    }

    try {
      return sliceImageToPixelBuffers(
        sourceImage.element,
        sourceImage.width,
        sourceImage.height,
        {
          columns: sliceColumns,
          rows: sliceRows,
          spacing: sliceSpacing,
          margin: sliceMargin,
          skipEmptyFrames,
        },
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
      return { frames: [] as PixelBuffer[], totalCells: 0, skippedEmptyCount: 0, truncated: false };
    }
  }, [
    isOpen,
    sourceImage,
    parsedDimensions,
    importMode,
    sliceColumns,
    sliceRows,
    sliceSpacing,
    sliceMargin,
    skipEmptyFrames,
    fitMode,
    samplingMode,
    alphaThreshold,
    maxColors,
  ]);

  const gifFrameBuffers = useMemo((): PixelBuffer[] => {
    if (
      !isOpen ||
      !sourceImage?.gifAnimation ||
      !parsedDimensions ||
      importMode !== 'gif-frames'
    ) {
      return [];
    }

    try {
      return sourceImage.gifAnimation.frames.map((frame) =>
        convertDecodedGifFrameToPixelBuffer(frame, {
          width: parsedDimensions.width,
          height: parsedDimensions.height,
          fitMode,
          samplingMode,
          alphaThreshold,
          maxColors,
        }),
      );
    } catch {
      return [];
    }
  }, [
    isOpen,
    sourceImage,
    parsedDimensions,
    importMode,
    fitMode,
    samplingMode,
    alphaThreshold,
    maxColors,
  ]);

  const multiFrames =
    importMode === 'sprite-sheet'
      ? slicedSheetResult.frames
      : importMode === 'gif-frames'
        ? gifFrameBuffers
        : [];

  const safeFrameIndex =
    multiFrames.length > 0 ? activeFrameIndex % multiFrames.length : 0;

  const activePreviewBuffer: PixelBuffer | null =
    importMode === 'single'
      ? singlePreviewBuffer
      : (multiFrames[safeFrameIndex] ?? null);

  // Playback timer for Animated GIF or Sprite Sheet frame preview
  useEffect(() => {
    if (!isOpen || !isPreviewPlaying || multiFrames.length <= 1) {
      return;
    }
    if (importMode === 'sprite-sheet' && sheetPreviewView === 'grid') {
      return;
    }

    const fps =
      importMode === 'gif-frames'
        ? (sourceImage?.gifAnimation?.estimatedFps ?? 8)
        : 6;
    const intervalMs = Math.max(40, Math.round(1000 / Math.max(1, fps)));
    const timer = window.setInterval(() => {
      setActiveFrameIndex((prev) => (prev + 1) % multiFrames.length);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [
    isOpen,
    isPreviewPlaying,
    multiFrames.length,
    importMode,
    sheetPreviewView,
    sourceImage,
  ]);

  const sheetGridPreviewUrl = useMemo((): string => {
    if (!isOpen || !sourceImage || importMode !== 'sprite-sheet') {
      return '';
    }
    return renderSpriteSheetGridPreviewDataUrl(
      sourceImage.element,
      sourceImage.width,
      sourceImage.height,
      sheetLayout.slices,
    );
  }, [isOpen, sourceImage, importMode, sheetLayout.slices]);

  const previewUrl = useMemo((): string => {
    if (!activePreviewBuffer) {
      return '';
    }
    const longestSide = Math.max(activePreviewBuffer.width, activePreviewBuffer.height);
    const previewScale = Math.max(2, Math.floor(240 / longestSide));
    return exportBufferToPngDataUrl(activePreviewBuffer, {
      scale: previewScale,
      backgroundColor: null,
    });
  }, [activePreviewBuffer]);

  const uniqueColorCount = useMemo(
    () => (activePreviewBuffer ? countUniqueBufferColors(activePreviewBuffer) : 0),
    [activePreviewBuffer],
  );

  const opaquePixelCount = useMemo(
    () => (activePreviewBuffer ? countOpaquePixels(activePreviewBuffer) : 0),
    [activePreviewBuffer],
  );

  const handleLoadFile = async (file: File): Promise<void> => {
    setIsLoadingFile(true);
    setErrorMessage(null);

    try {
      const [element, gifAnimation] = await Promise.all([
        loadImageElementFromFile(file),
        tryDecodeGifFile(file).catch(() => null),
      ]);

      const nextLoaded: LoadedSourceImage = {
        element,
        filename: file.name,
        width: element.naturalWidth,
        height: element.naturalHeight,
        gifAnimation,
      };
      setSourceImage(nextLoaded);
      setActiveFrameIndex(0);

      const suggested = suggestSpriteSheetGrid(
        element.naturalWidth,
        element.naturalHeight,
      );
      setSliceColumns(suggested.columns);
      setSliceRows(suggested.rows);
      setSliceSpacing(0);
      setSliceMargin(0);

      if (gifAnimation && gifAnimation.frames.length >= 2) {
        setImportMode('gif-frames');
        setIsPreviewPlaying(true);
        const matched =
          gifAnimation.width <= MAX_GRID_SIZE && gifAnimation.height <= MAX_GRID_SIZE
            ? {
                width: clampGridSize(gifAnimation.width),
                height: clampGridSize(gifAnimation.height),
              }
            : computeProportionalGridSize(
                gifAnimation.width,
                gifAnimation.height,
                Math.max(currentDimensions.width, currentDimensions.height),
              );
        setWidthInput(String(matched.width));
        setHeightInput(String(matched.height));
        setSamplingMode(
          gifAnimation.width <= MAX_GRID_SIZE && gifAnimation.height <= MAX_GRID_SIZE
            ? 'nearest'
            : 'smooth',
        );
      } else {
        setImportMode('single');
        setSheetPreviewView('grid');
        if (
          element.naturalWidth <= MAX_GRID_SIZE &&
          element.naturalHeight <= MAX_GRID_SIZE
        ) {
          setSamplingMode('nearest');
        } else {
          setSamplingMode('smooth');
        }
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load the selected image.',
      );
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleChangeImportMode = (nextMode: ImportModalMode): void => {
    setImportMode(nextMode);
    setActiveFrameIndex(0);
    if (nextMode === 'sprite-sheet' && sourceImage) {
      const layout = computeSpriteSheetSlices(sourceImage.width, sourceImage.height, {
        columns: sliceColumns,
        rows: sliceRows,
        spacing: sliceSpacing,
        margin: sliceMargin,
      });
      if (layout.cellWidth > 0 && layout.cellHeight > 0) {
        const cellW = Math.round(layout.cellWidth);
        const cellH = Math.round(layout.cellHeight);
        if (cellW <= MAX_GRID_SIZE && cellH <= MAX_GRID_SIZE) {
          setWidthInput(String(clampGridSize(cellW)));
          setHeightInput(String(clampGridSize(cellH)));
          setSamplingMode('nearest');
        }
      }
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

    const refW =
      importMode === 'sprite-sheet' && sheetLayout.cellWidth > 0
        ? sheetLayout.cellWidth
        : sourceImage.width;
    const refH =
      importMode === 'sprite-sheet' && sheetLayout.cellHeight > 0
        ? sheetLayout.cellHeight
        : sourceImage.height;

    const matched = computeProportionalGridSize(refW, refH, maxSide);
    setWidthInput(String(matched.width));
    setHeightInput(String(matched.height));
  };

  const handleMatchSliceCellSize = (): void => {
    if (sheetLayout.cellWidth <= 0 || sheetLayout.cellHeight <= 0) {
      return;
    }
    const matched =
      sheetLayout.cellWidth <= MAX_GRID_SIZE && sheetLayout.cellHeight <= MAX_GRID_SIZE
        ? {
            width: clampGridSize(Math.round(sheetLayout.cellWidth)),
            height: clampGridSize(Math.round(sheetLayout.cellHeight)),
          }
        : computeProportionalGridSize(
            sheetLayout.cellWidth,
            sheetLayout.cellHeight,
            MAX_GRID_SIZE,
          );
    setWidthInput(String(matched.width));
    setHeightInput(String(matched.height));
  };

  const handleStepFrame = (delta: -1 | 1): void => {
    if (multiFrames.length <= 1) {
      return;
    }
    setIsPreviewPlaying(false);
    setActiveFrameIndex((prev) => (prev + delta + multiFrames.length) % multiFrames.length);
  };

  const canConfirmImport =
    importMode === 'single'
      ? singlePreviewBuffer !== null
      : multiFrames.length > 0 && Boolean(onImportFrames);

  const handleConfirmImport = (): void => {
    if (!sourceImage) {
      return;
    }
    if (importMode === 'single') {
      if (!singlePreviewBuffer) {
        return;
      }
      onImport(singlePreviewBuffer, destination, sourceImage.filename);
      onClose();
      return;
    }

    if (multiFrames.length === 0 || !onImportFrames) {
      return;
    }
    const detectedFps =
      importMode === 'gif-frames'
        ? sourceImage.gifAnimation?.estimatedFps
        : undefined;

    let frameDurationsMs: readonly (number | undefined)[] | undefined;
    if (importMode === 'gif-frames' && sourceImage.gifAnimation) {
      const delays = sourceImage.gifAnimation.frames.map((frame) => frame.delayMs);
      const firstDelay = delays[0];
      const hasVariableTiming = delays.some((delay) => delay !== firstDelay);
      if (hasVariableTiming) {
        frameDurationsMs = delays;
      }
    }

    onImportFrames(multiFrames, sourceImage.filename, detectedFps, frameDurationsMs);
    onClose();
  };

  const confirmLabel =
    importMode === 'single'
      ? 'Import to Canvas'
      : `Import ${multiFrames.length} Frame${multiFrames.length === 1 ? '' : 's'} as Tabs`;

  return (
    <Modal
      isOpen={isOpen}
      title="Import Image, Sprite Sheet, or Animated GIF"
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
            disabled={!canConfirmImport}
            onClick={handleConfirmImport}
          >
            {confirmLabel}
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
            importMode={importMode}
            gifFrameCount={sourceImage.gifAnimation?.frames.length ?? 0}
            gifEstimatedFps={sourceImage.gifAnimation?.estimatedFps ?? 8}
            gifTruncated={Boolean(sourceImage.gifAnimation?.truncated)}
            sliceColumns={sliceColumns}
            sliceRows={sliceRows}
            sliceSpacing={sliceSpacing}
            sliceMargin={sliceMargin}
            skipEmptyFrames={skipEmptyFrames}
            sliceCellWidth={sheetLayout.cellWidth}
            sliceCellHeight={sheetLayout.cellHeight}
            sliceTruncated={sheetLayout.truncated}
            destination={destination}
            widthInput={widthInput}
            heightInput={heightInput}
            parsedDimensions={parsedDimensions}
            fitMode={fitMode}
            samplingMode={samplingMode}
            maxColors={maxColors}
            alphaThreshold={alphaThreshold}
            onChangeFile={() => fileInputRef.current?.click()}
            onChangeImportMode={handleChangeImportMode}
            onChangeSliceColumns={setSliceColumns}
            onChangeSliceRows={setSliceRows}
            onChangeSliceSpacing={setSliceSpacing}
            onChangeSliceMargin={setSliceMargin}
            onToggleSkipEmptyFrames={() => setSkipEmptyFrames((prev) => !prev)}
            onMatchSliceCellSize={handleMatchSliceCellSize}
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
            importMode={importMode}
            sheetPreviewView={sheetPreviewView}
            previewUrl={previewUrl}
            sheetGridPreviewUrl={sheetGridPreviewUrl}
            previewBuffer={activePreviewBuffer}
            frameCount={multiFrames.length}
            activeFrameIndex={safeFrameIndex}
            isPreviewPlaying={isPreviewPlaying}
            skippedEmptyCount={slicedSheetResult.skippedEmptyCount}
            gifEstimatedFps={sourceImage.gifAnimation?.estimatedFps ?? 8}
            uniqueColorCount={uniqueColorCount}
            opaquePixelCount={opaquePixelCount}
            onChangeSheetPreviewView={setSheetPreviewView}
            onStepFrame={handleStepFrame}
            onTogglePreviewPlaying={() => setIsPreviewPlaying((prev) => !prev)}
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
