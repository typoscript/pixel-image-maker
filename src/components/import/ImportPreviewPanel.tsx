import type { DragEvent } from 'react';
import type { PixelBuffer } from '../../types';

export interface ImportPreviewPanelProps {
  previewUrl: string;
  previewBuffer: PixelBuffer | null;
  uniqueColorCount: number;
  opaquePixelCount: number;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave: () => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
}

/**
 * Right-hand preview column of `ImportModal` showing the live downsampled pixel art
 * image, drag-and-drop file replacement, and result summary metrics.
 */
export function ImportPreviewPanel({
  previewUrl,
  previewBuffer,
  uniqueColorCount,
  opaquePixelCount,
  onDragOver,
  onDragLeave,
  onDrop,
}: ImportPreviewPanelProps) {
  return (
    <div className="modal-preview-panel">
      <span className="field-label">Pixel Art Preview</span>
      <div
        className="export-preview-stage"
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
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
