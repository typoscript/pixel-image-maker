import type { DragEvent } from 'react';
import type { PixelBuffer } from '../../types';
import type { ImportModalMode } from './ImportControlsPanel';

export type SheetPreviewView = 'grid' | 'frames';

export interface ImportPreviewPanelProps {
  importMode: ImportModalMode;
  sheetPreviewView: SheetPreviewView;
  previewUrl: string;
  sheetGridPreviewUrl: string;
  previewBuffer: PixelBuffer | null;
  frameCount: number;
  activeFrameIndex: number;
  isPreviewPlaying: boolean;
  skippedEmptyCount: number;
  gifEstimatedFps: number;
  uniqueColorCount: number;
  opaquePixelCount: number;
  onChangeSheetPreviewView: (view: SheetPreviewView) => void;
  onStepFrame: (delta: -1 | 1) => void;
  onTogglePreviewPlaying: () => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave: () => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
}

/**
 * Right-hand preview column of `ImportModal` showing live downsampled pixel art,
 * sprite sheet slice-grid overlays, animated frame scrubbing/playback, and metrics.
 */
export function ImportPreviewPanel({
  importMode,
  sheetPreviewView,
  previewUrl,
  sheetGridPreviewUrl,
  previewBuffer,
  frameCount,
  activeFrameIndex,
  isPreviewPlaying,
  skippedEmptyCount,
  gifEstimatedFps,
  uniqueColorCount,
  opaquePixelCount,
  onChangeSheetPreviewView,
  onStepFrame,
  onTogglePreviewPlaying,
  onDragOver,
  onDragLeave,
  onDrop,
}: ImportPreviewPanelProps) {
  const isMultiFrame = importMode !== 'single';
  const showSheetGrid = importMode === 'sprite-sheet' && sheetPreviewView === 'grid';
  const activeImageUrl = showSheetGrid ? sheetGridPreviewUrl : previewUrl;

  return (
    <div className="modal-preview-panel">
      <div className="panel-header">
        <span className="field-label">
          {importMode === 'single'
            ? 'Pixel Art Preview'
            : importMode === 'sprite-sheet'
              ? 'Sprite Sheet Preview'
              : 'Animated GIF Preview'}
        </span>
        {importMode === 'sprite-sheet' && (
          <div className="import-preview-tabs" role="group" aria-label="Sprite Sheet Preview Mode">
            <button
              type="button"
              className={`color-ramp-chip ${sheetPreviewView === 'grid' ? 'is-active' : ''}`}
              aria-pressed={sheetPreviewView === 'grid'}
              onClick={() => onChangeSheetPreviewView('grid')}
            >
              Grid
            </button>
            <button
              type="button"
              className={`color-ramp-chip ${sheetPreviewView === 'frames' ? 'is-active' : ''}`}
              aria-pressed={sheetPreviewView === 'frames'}
              onClick={() => onChangeSheetPreviewView('frames')}
            >
              Frames ({frameCount})
            </button>
          </div>
        )}
      </div>

      <div
        className="export-preview-stage"
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        {activeImageUrl ? (
          <img
            src={activeImageUrl}
            alt={
              showSheetGrid
                ? 'Sprite sheet slice grid preview'
                : 'Pixelated import preview'
            }
            className="export-preview-img"
          />
        ) : (
          <span className="field-label">
            {isMultiFrame && frameCount === 0
              ? 'No non-empty frames matched the current slice settings'
              : 'Enter valid grid dimensions to preview'}
          </span>
        )}
      </div>

      {isMultiFrame && !showSheetGrid && frameCount > 1 && (
        <div className="import-frame-scrubber" aria-label="Frame Preview Controls">
          <button
            type="button"
            className="btn-secondary import-scrubber-btn"
            aria-label="Previous Frame"
            onClick={() => onStepFrame(-1)}
          >
            ◀
          </button>
          <button
            type="button"
            className={`btn-secondary import-scrubber-btn ${isPreviewPlaying ? 'is-active' : ''}`}
            onClick={onTogglePreviewPlaying}
          >
            {isPreviewPlaying ? 'Pause' : 'Play'}
          </button>
          <span className="status-mono import-frame-counter">
            Frame {Math.min(activeFrameIndex + 1, frameCount)} / {frameCount}
          </span>
          <button
            type="button"
            className="btn-secondary import-scrubber-btn"
            aria-label="Next Frame"
            onClick={() => onStepFrame(1)}
          >
            ▶
          </button>
        </div>
      )}

      <div className="export-meta-box">
        {isMultiFrame && (
          <div className="export-meta-row">
            <span>Frames to Import</span>
            <span className="status-mono">
              {frameCount} tab{frameCount === 1 ? '' : 's'}
              {importMode === 'sprite-sheet' && skippedEmptyCount > 0
                ? ` (${skippedEmptyCount} empty skipped)`
                : ''}
            </span>
          </div>
        )}
        {importMode === 'gif-frames' && (
          <div className="export-meta-row">
            <span>Detected Speed</span>
            <span className="status-mono">{gifEstimatedFps} FPS</span>
          </div>
        )}
        <div className="export-meta-row">
          <span>{isMultiFrame ? 'Frame Grid' : 'Result Grid'}</span>
          <span className="status-mono">
            {previewBuffer ? `${previewBuffer.width}x${previewBuffer.height}` : '--'}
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
  );
}
