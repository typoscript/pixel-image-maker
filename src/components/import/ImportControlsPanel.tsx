import { MAX_IMPORT_FRAMES } from '../../engine/gifImporter';
import { MAX_GRID_SIZE, MIN_GRID_SIZE } from '../../types';
import type {
  ColorLimitOption,
  GridDimensions,
  ImageFitMode,
  ImageSamplingMode,
  ImportDestination,
} from '../../types';

export type ImportModalMode = 'single' | 'sprite-sheet' | 'gif-frames';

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

const DESTINATION_OPTIONS: readonly { value: ImportDestination; label: string }[] = [
  { value: 'new-layer', label: 'New Layer' },
  { value: 'replace-layer', label: 'Replace Layer' },
  { value: 'new-tab', label: 'New Tab' },
];

export interface ImportControlsPanelProps {
  sourceFilename: string;
  sourceWidth: number;
  sourceHeight: number;
  importMode: ImportModalMode;
  gifFrameCount: number;
  gifEstimatedFps: number;
  gifTruncated: boolean;
  sliceColumns: number;
  sliceRows: number;
  sliceSpacing: number;
  sliceMargin: number;
  skipEmptyFrames: boolean;
  sliceCellWidth: number;
  sliceCellHeight: number;
  sliceTruncated: boolean;
  destination: ImportDestination;
  widthInput: string;
  heightInput: string;
  parsedDimensions: GridDimensions | null;
  fitMode: ImageFitMode;
  samplingMode: ImageSamplingMode;
  maxColors: ColorLimitOption;
  alphaThreshold: number;
  onChangeFile: () => void;
  onChangeImportMode: (mode: ImportModalMode) => void;
  onChangeSliceColumns: (cols: number) => void;
  onChangeSliceRows: (rows: number) => void;
  onChangeSliceSpacing: (spacing: number) => void;
  onChangeSliceMargin: (margin: number) => void;
  onToggleSkipEmptyFrames: () => void;
  onMatchSliceCellSize: () => void;
  onChangeDestination: (destination: ImportDestination) => void;
  onApplyPreset: (size: number) => void;
  onMatchSourceRatio: () => void;
  onChangeWidthInput: (value: string) => void;
  onChangeHeightInput: (value: string) => void;
  onChangeFitMode: (mode: ImageFitMode) => void;
  onChangeSamplingMode: (mode: ImageSamplingMode) => void;
  onChangeMaxColors: (limit: ColorLimitOption) => void;
  onChangeAlphaThreshold: (threshold: number) => void;
}

/**
 * Left-hand configuration column of `ImportModal` covering import mode
 * (`Single Image` / `Sprite Sheet` / `GIF Frames`), slice grid settings, destination,
 * target grid dimensions, fit mode, resampling filter, palette quantization, and alpha threshold.
 */
export function ImportControlsPanel({
  sourceFilename,
  sourceWidth,
  sourceHeight,
  importMode,
  gifFrameCount,
  gifEstimatedFps,
  gifTruncated,
  sliceColumns,
  sliceRows,
  sliceSpacing,
  sliceMargin,
  skipEmptyFrames,
  sliceCellWidth,
  sliceCellHeight,
  sliceTruncated,
  destination,
  widthInput,
  heightInput,
  parsedDimensions,
  fitMode,
  samplingMode,
  maxColors,
  alphaThreshold,
  onChangeFile,
  onChangeImportMode,
  onChangeSliceColumns,
  onChangeSliceRows,
  onChangeSliceSpacing,
  onChangeSliceMargin,
  onToggleSkipEmptyFrames,
  onMatchSliceCellSize,
  onChangeDestination,
  onApplyPreset,
  onMatchSourceRatio,
  onChangeWidthInput,
  onChangeHeightInput,
  onChangeFitMode,
  onChangeSamplingMode,
  onChangeMaxColors,
  onChangeAlphaThreshold,
}: ImportControlsPanelProps) {
  const hasAnimatedGif = gifFrameCount >= 2;

  return (
    <div className="modal-controls">
      <div className="import-source-bar">
        <div className="import-source-info">
          <span className="import-source-name" title={sourceFilename}>
            {sourceFilename}
          </span>
          <span className="field-label">
            Source: {sourceWidth}x{sourceHeight} px
            {hasAnimatedGif ? ` · ${gifFrameCount} GIF frames (~${gifEstimatedFps} FPS)` : ''}
          </span>
        </div>
        <button type="button" className="btn-secondary" onClick={onChangeFile}>
          Change File
        </button>
      </div>

      <div className="field-group">
        <span className="field-label">Import Mode</span>
        <div className="segmented-control" role="group" aria-label="Import Mode">
          <button
            type="button"
            className={`segmented-btn ${importMode === 'single' ? 'is-active' : ''}`}
            aria-pressed={importMode === 'single'}
            onClick={() => onChangeImportMode('single')}
          >
            Single Image
          </button>
          <button
            type="button"
            className={`segmented-btn ${importMode === 'sprite-sheet' ? 'is-active' : ''}`}
            aria-pressed={importMode === 'sprite-sheet'}
            onClick={() => onChangeImportMode('sprite-sheet')}
          >
            Sprite Sheet
          </button>
          {hasAnimatedGif && (
            <button
              type="button"
              className={`segmented-btn ${importMode === 'gif-frames' ? 'is-active' : ''}`}
              aria-pressed={importMode === 'gif-frames'}
              onClick={() => onChangeImportMode('gif-frames')}
            >
              GIF ({gifFrameCount})
            </button>
          )}
        </div>
      </div>

      {importMode === 'single' && (
        <div className="field-group">
          <span className="field-label">Import Destination</span>
          <div className="segmented-control" role="group" aria-label="Import Destination">
            {DESTINATION_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`segmented-btn ${destination === option.value ? 'is-active' : ''}`}
                aria-pressed={destination === option.value}
                onClick={() => onChangeDestination(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {importMode === 'sprite-sheet' && (
        <div className="import-slicer-box">
          <div className="panel-header">
            <span className="field-label">Sprite Sheet Grid</span>
            {sliceCellWidth > 0 && sliceCellHeight > 0 && (
              <button
                type="button"
                className="link-action-btn"
                title="Set target frame size to match each sliced cell's pixel size"
                onClick={onMatchSliceCellSize}
              >
                Cell {Math.round(sliceCellWidth)}x{Math.round(sliceCellHeight)} → Grid
              </button>
            )}
          </div>

          <div className="import-slicer-grid">
            <label className="field-group">
              <span className="field-label">Columns</span>
              <input
                type="number"
                className="field-input"
                min={1}
                max={MAX_IMPORT_FRAMES}
                step={1}
                value={sliceColumns}
                aria-label="Sprite Sheet Columns"
                onChange={(event) => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) {
                    onChangeSliceColumns(Math.max(1, Math.min(MAX_IMPORT_FRAMES, Math.trunc(next))));
                  }
                }}
              />
            </label>
            <label className="field-group">
              <span className="field-label">Rows</span>
              <input
                type="number"
                className="field-input"
                min={1}
                max={MAX_IMPORT_FRAMES}
                step={1}
                value={sliceRows}
                aria-label="Sprite Sheet Rows"
                onChange={(event) => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) {
                    onChangeSliceRows(Math.max(1, Math.min(MAX_IMPORT_FRAMES, Math.trunc(next))));
                  }
                }}
              />
            </label>
            <label className="field-group">
              <span className="field-label">Spacing</span>
              <input
                type="number"
                className="field-input"
                min={0}
                max={64}
                step={1}
                value={sliceSpacing}
                aria-label="Sprite Sheet Cell Spacing"
                onChange={(event) => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) {
                    onChangeSliceSpacing(Math.max(0, Math.min(64, Math.trunc(next))));
                  }
                }}
              />
            </label>
            <label className="field-group">
              <span className="field-label">Margin</span>
              <input
                type="number"
                className="field-input"
                min={0}
                max={64}
                step={1}
                value={sliceMargin}
                aria-label="Sprite Sheet Outer Margin"
                onChange={(event) => {
                  const next = Number(event.target.value);
                  if (Number.isFinite(next)) {
                    onChangeSliceMargin(Math.max(0, Math.min(64, Math.trunc(next))));
                  }
                }}
              />
            </label>
          </div>

          <label className="transform-aspect-toggle">
            <input
              type="checkbox"
              checked={skipEmptyFrames}
              onChange={onToggleSkipEmptyFrames}
            />
            <span>Skip empty transparent cells</span>
          </label>

          {sliceTruncated && (
            <p className="import-mode-note">
              Capped at the first {MAX_IMPORT_FRAMES} frames to keep workspace fast.
            </p>
          )}
        </div>
      )}

      {importMode === 'gif-frames' && (
        <div className="import-slicer-box">
          <p className="import-mode-note">
            Imports <strong>{gifFrameCount} frames</strong> as sequential canvas tabs and
            syncs Live Preview playback to <strong>{gifEstimatedFps} FPS</strong>.
            {gifTruncated ? ` (Capped at ${MAX_IMPORT_FRAMES} frames.)` : ''}
          </p>
        </div>
      )}

      <div className="field-group">
        <div className="panel-header">
          <span className="field-label">
            {importMode === 'single' ? 'Target Grid Size (8-100)' : 'Target Frame Grid (8-100)'}
          </span>
          <button
            type="button"
            className="link-action-btn"
            title="Adjust target dimensions to match the source aspect ratio"
            onClick={onMatchSourceRatio}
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
                onClick={() => onApplyPreset(preset)}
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
              onChange={(event) => onChangeWidthInput(event.target.value)}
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
              onChange={(event) => onChangeHeightInput(event.target.value)}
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
              onClick={() => onChangeFitMode(option.value)}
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
              onClick={() => onChangeSamplingMode(option.value)}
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
              onClick={() => onChangeMaxColors(option.value)}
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
          onChange={(event) => onChangeAlphaThreshold(Number(event.target.value))}
        />
      </label>
    </div>
  );
}
