import type { TransientCopyStatus } from '../../hooks/useTransientCopy';
import type { ExportFormat } from '../../types';
import { FORMAT_LABELS } from './exportModalUtils';

export interface ExportPreviewPanelProps {
  isSpriteSheet: boolean;
  isAnimatedGif: boolean;
  effectiveFormat: ExportFormat;
  previewUrl: string;
  spriteSheetJson: string;
  svgMarkup: string;
  svgCopyStatus: TransientCopyStatus;
  jsonCopyStatus: TransientCopyStatus;
  onCopySvg: () => void;
  onCopyJson: () => void;
  onDownloadJson: () => void;
}

/**
 * Right-hand preview column of `ExportModal`, rendering the live image/GIF preview,
 * optional Sprite Sheet JSON metadata actions, and optimized SVG markup viewer.
 */
export function ExportPreviewPanel({
  isSpriteSheet,
  isAnimatedGif,
  effectiveFormat,
  previewUrl,
  spriteSheetJson,
  svgMarkup,
  svgCopyStatus,
  jsonCopyStatus,
  onCopySvg,
  onCopyJson,
  onDownloadJson,
}: ExportPreviewPanelProps) {
  const previewTitle = isAnimatedGif
    ? 'Animated GIF Preview'
    : isSpriteSheet
      ? `Sprite Sheet ${FORMAT_LABELS[effectiveFormat]} Preview`
      : effectiveFormat === 'svg'
        ? 'Optimized SVG Preview'
        : effectiveFormat === 'ico'
          ? 'Favicon Square Preview'
          : `${FORMAT_LABELS[effectiveFormat]} Preview`;

  const previewAlt = isAnimatedGif
    ? 'Animated GIF export preview'
    : `${FORMAT_LABELS[effectiveFormat]} export preview`;

  return (
    <div className="modal-preview-panel">
      <span className="field-label">{previewTitle}</span>
      <div className="export-preview-stage">
        <img
          src={previewUrl}
          alt={previewAlt}
          className="export-preview-img"
        />
      </div>

      {isSpriteSheet && spriteSheetJson && (
        <div className="export-json-bar">
          <span className="field-label">Frame Metadata (JSON)</span>
          <div className="export-json-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={onCopyJson}
            >
              {jsonCopyStatus === 'copied'
                ? 'Copied!'
                : jsonCopyStatus === 'failed'
                  ? 'Failed'
                  : 'Copy JSON'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={onDownloadJson}
            >
              Download JSON
            </button>
          </div>
        </div>
      )}

      {!isAnimatedGif && effectiveFormat === 'svg' && (
        <>
          <div className="panel-header">
            <span className="field-label">SVG Markup</span>
            <button
              type="button"
              className="btn-secondary"
              onClick={onCopySvg}
            >
              {svgCopyStatus === 'copied'
                ? 'Copied!'
                : svgCopyStatus === 'failed'
                  ? 'Copy Failed'
                  : 'Copy SVG'}
            </button>
          </div>
          <pre className="svg-code-preview">{svgMarkup}</pre>
        </>
      )}
    </div>
  );
}
