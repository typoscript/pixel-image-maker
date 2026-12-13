import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { loadImageElementFromFile } from '../engine/imageImporter';
import type {
  CanvasReferenceOverlay,
  ImageFitMode,
  ReferenceOverlayPlacement,
} from '../types';
import { Modal } from './Modal';

export interface ReferenceOverlayModalProps {
  isOpen: boolean;
  overlay: CanvasReferenceOverlay | null;
  onClose: () => void;
  onChangeOverlay: (nextOverlay: CanvasReferenceOverlay | null) => void;
}

const FIT_MODES: readonly { id: ImageFitMode; label: string }[] = [
  { id: 'contain', label: 'Contain' },
  { id: 'cover', label: 'Cover' },
  { id: 'stretch', label: 'Stretch' },
];

const PLACEMENT_OPTIONS: readonly {
  id: ReferenceOverlayPlacement;
  label: string;
}[] = [
  { id: 'behind', label: 'Behind Pixels' },
  { id: 'above', label: 'Above Pixels' },
];

/**
 * Modal for configuring a non-destructive tracing reference image overlay on the canvas.
 * Reference overlays are strictly visual guides and are never exported or saved into pixels.
 */
export function ReferenceOverlayModal({
  isOpen,
  overlay,
  onClose,
  onChangeOverlay,
}: ReferenceOverlayModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadSelectedFile = async (file: File): Promise<void> => {
    setErrorMessage(null);
    try {
      const image = await loadImageElementFromFile(file);
      onChangeOverlay({
        image,
        filename: file.name,
        visible: true,
        opacity: overlay?.opacity ?? 0.35,
        placement: overlay?.placement ?? 'behind',
        fitMode: overlay?.fitMode ?? 'contain',
      });
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Could not load the selected reference image.',
      );
    }
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) {
      void loadSelectedFile(file);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setIsDraggingFile(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void loadSelectedFile(file);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      title="Tracing Reference Overlay"
      titleId="reference-overlay-modal-title"
      closeLabel="Close Reference Overlay Dialog"
      onClose={onClose}
      footer={
        <>
          {overlay && (
            <button
              type="button"
              className="btn-secondary is-danger-text"
              onClick={() => {
                onChangeOverlay(null);
                setErrorMessage(null);
              }}
            >
              Remove Image
            </button>
          )}
          <button type="button" className="btn-primary" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      <div className="reference-modal-body">
        <div
          className={`import-dropzone ${isDraggingFile ? 'is-dragging' : ''}`}
          role="button"
          tabIndex={0}
          aria-label="Upload or drop a reference image for tracing"
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={handleDrop}
        >
          <p className="import-dropzone-title">
            {overlay ? `Loaded: ${overlay.filename}` : 'Drop a reference image or click to browse'}
          </p>
          <p className="import-dropzone-hint">
            PNG, JPG, WebP, GIF, SVG, BMP — shown only as a tracing guide (excluded from exports).
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            aria-hidden="true"
            onChange={handleFileInputChange}
          />
        </div>

        {errorMessage && (
          <p className="validation-error" role="alert">
            {errorMessage}
          </p>
        )}

        {overlay && (
          <div className="reference-controls-grid">
            <div className="field-group">
              <span className="field-label">Visibility</span>
              <div className="option-row">
                <button
                  type="button"
                  className={`option-pill ${overlay.visible ? 'is-active' : ''}`}
                  aria-pressed={overlay.visible}
                  onClick={() => onChangeOverlay({ ...overlay, visible: true })}
                >
                  Visible
                </button>
                <button
                  type="button"
                  className={`option-pill ${!overlay.visible ? 'is-active' : ''}`}
                  aria-pressed={!overlay.visible}
                  onClick={() => onChangeOverlay({ ...overlay, visible: false })}
                >
                  Hidden
                </button>
              </div>
            </div>

            <div className="field-group">
              <span className="field-label">Placement</span>
              <div className="option-row">
                {PLACEMENT_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={`option-pill ${overlay.placement === option.id ? 'is-active' : ''}`}
                    aria-pressed={overlay.placement === option.id}
                    onClick={() =>
                      onChangeOverlay({ ...overlay, placement: option.id })
                    }
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="field-group">
              <div className="panel-header">
                <span className="field-label">Opacity</span>
                <span className="panel-badge">
                  {Math.round(overlay.opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                className="range-slider"
                min={5}
                max={90}
                step={5}
                value={Math.round(overlay.opacity * 100)}
                aria-label="Reference Overlay Opacity"
                onChange={(event) =>
                  onChangeOverlay({
                    ...overlay,
                    opacity: Number(event.target.value) / 100,
                  })
                }
              />
            </label>

            <div className="field-group">
              <span className="field-label">Fit Mode</span>
              <div className="option-row">
                {FIT_MODES.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={`option-pill ${overlay.fitMode === option.id ? 'is-active' : ''}`}
                    aria-pressed={overlay.fitMode === option.id}
                    onClick={() =>
                      onChangeOverlay({ ...overlay, fitMode: option.id })
                    }
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
