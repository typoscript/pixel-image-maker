import type { DragEvent } from 'react';
import { UploadIcon } from '../icons';

export interface ImportDropzoneProps {
  isDraggingOver: boolean;
  isLoadingFile: boolean;
  onBrowseFiles: () => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave: () => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
}

/**
 * Click-or-drop file uploader displayed in `ImportModal` before an image is selected.
 */
export function ImportDropzone({
  isDraggingOver,
  isLoadingFile,
  onBrowseFiles,
  onDragOver,
  onDragLeave,
  onDrop,
}: ImportDropzoneProps) {
  return (
    <div
      className={`import-dropzone ${isDraggingOver ? 'is-dragging' : ''}`}
      role="button"
      tabIndex={0}
      aria-label="Upload or drop an image file"
      onClick={onBrowseFiles}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onBrowseFiles();
        }
      }}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <UploadIcon size={32} strokeWidth={1.75} />
      <p className="import-dropzone-title">
        {isLoadingFile
          ? 'Loading image...'
          : 'Click to choose an image or drag and drop here'}
      </p>
      <p className="import-dropzone-hint">
        Supports PNG, JPG, WebP, Animated GIF, Sprite Sheets, SVG, BMP, ICO, and AVIF
      </p>
    </div>
  );
}
