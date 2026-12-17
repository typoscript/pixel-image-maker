import { DEFAULT_ANIMATION_FPS } from '../engine/exporters';
import { useExportModalState } from '../hooks/useExportModalState';
import type {
  AnimationDirection,
  CanvasDocument,
  PixelBuffer,
} from '../types';
import { Modal } from './Modal';
import { AnimatedGifOptionsSection } from './export/AnimatedGifOptionsSection';
import { ExportFormatOptions } from './export/ExportFormatOptions';
import { ExportMetaBox } from './export/ExportMetaBox';
import { ExportPreviewPanel } from './export/ExportPreviewPanel';
import { SpriteSheetOptionsSection } from './export/SpriteSheetOptionsSection';
import { EXPORT_FORMAT_OPTIONS, PADDING_CHOICES } from './export/exportModalUtils';

export interface ExportModalProps {
  isOpen: boolean;
  buffer: PixelBuffer;
  documentName?: string;
  documents?: readonly CanvasDocument[];
  initialAnimationFps?: number;
  initialAnimationDirection?: AnimationDirection;
  onClose: () => void;
}

/**
 * Modal dialog for previewing and downloading crisp PNG, optimized SVG,
 * WebP, JPG, multi-size ICO (Favicon), multi-tab Sprite Sheets (+ JSON metadata),
 * and multi-tab Animated GIF exports, with optional transparent border trimming
 * and uniform grid-pixel padding.
 */
export function ExportModal({
  isOpen,
  buffer,
  documentName,
  documents = [],
  initialAnimationFps = DEFAULT_ANIMATION_FPS,
  initialAnimationDirection = 'forward',
  onClose,
}: ExportModalProps) {
  const state = useExportModalState({
    isOpen,
    buffer,
    documentName,
    documents,
    initialAnimationFps,
    initialAnimationDirection,
  });

  return (
    <Modal
      isOpen={isOpen}
      title="Export Artwork"
      titleId="export-modal-title"
      closeLabel="Close Export Dialog"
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
            disabled={state.isExporting}
            onClick={() => {
              void state.handleDownload();
            }}
          >
            {state.downloadLabel}
          </button>
        </>
      }
    >
      <div className="modal-grid">
        <div className="modal-controls">
          <div className="field-group">
            <span className="field-label">Source</span>
            <div className="segmented-control" role="tablist" aria-label="Export Source">
              <button
                type="button"
                role="tab"
                aria-selected={state.effectiveSourceMode === 'active'}
                className={`segmented-btn ${state.effectiveSourceMode === 'active' ? 'is-active' : ''}`}
                onClick={() => state.handleChangeSourceMode('active')}
              >
                Active Tab
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={state.isSpriteSheet}
                disabled={!state.canExportMultiTab}
                title={
                  state.canExportMultiTab
                    ? `Pack all ${documents.length} open canvas tabs into a single sprite sheet`
                    : 'Open 2 or more canvas tabs to export a combined sprite sheet'
                }
                className={`segmented-btn ${state.isSpriteSheet ? 'is-active' : ''}`}
                onClick={() => state.handleChangeSourceMode('spritesheet')}
              >
                Sheet ({Math.max(1, documents.length)})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={state.isAnimatedGif}
                disabled={!state.canExportMultiTab}
                title={
                  state.canExportMultiTab
                    ? `Export all ${documents.length} open canvas tabs as an Animated GIF`
                    : 'Open 2 or more canvas tabs to export an Animated GIF'
                }
                className={`segmented-btn ${state.isAnimatedGif ? 'is-active' : ''}`}
                onClick={() => state.handleChangeSourceMode('gif')}
              >
                Anim GIF ({Math.max(1, documents.length)})
              </button>
            </div>
          </div>

          {!state.isAnimatedGif && (
            <div className="field-group">
              <span className="field-label">Format</span>
              <div className="segmented-control" role="tablist" aria-label="Export Format">
                {EXPORT_FORMAT_OPTIONS.map((option) => {
                  const disabledForSheet =
                    state.isSpriteSheet && option.value === 'ico';
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="tab"
                      disabled={disabledForSheet}
                      title={
                        disabledForSheet
                          ? 'ICO format is available for single-tab exports'
                          : undefined
                      }
                      aria-selected={state.effectiveFormat === option.value}
                      className={`segmented-btn ${state.effectiveFormat === option.value ? 'is-active' : ''}`}
                      onClick={() => state.setFormat(option.value)}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {state.isAnimatedGif && (
            <AnimatedGifOptionsSection
              fps={state.gifFps}
              direction={state.gifDirection}
              loopInfinite={state.gifLoopInfinite}
              customTimingFrameCount={state.gifCustomTimingCount}
              totalLoopDurationMs={state.gifTotalDurationMs}
              onChangeFps={state.setGifFps}
              onChangeDirection={state.setGifDirection}
              onChangeLoopInfinite={state.setGifLoopInfinite}
            />
          )}

          <div className="field-group">
            <div className="panel-header">
              <span className="field-label">Crop &amp; Padding (Grid px)</span>
              <button
                type="button"
                className={`export-toggle-chip ${state.trimTransparent ? 'is-active' : ''}`}
                aria-pressed={state.trimTransparent}
                title={
                  state.isMultiTabExport
                    ? 'Crop transparent outer margins from every tab before centering'
                    : 'Automatically crop empty transparent borders around opaque pixels'
                }
                onClick={state.toggleTrimTransparent}
              >
                {state.trimTransparent ? '✓ ' : ''}
                {state.isMultiTabExport ? 'Trim Each Frame' : 'Trim Transparent'}
              </button>
            </div>
            <div className="padding-grid" role="group" aria-label="Export Padding">
              {PADDING_CHOICES.map((pad) => (
                <button
                  key={pad}
                  type="button"
                  className={`preset-btn ${state.padding === pad ? 'is-active' : ''}`}
                  aria-pressed={state.padding === pad}
                  onClick={() => state.setPadding(pad)}
                >
                  {pad}px
                </button>
              ))}
            </div>
          </div>

          {state.isSpriteSheet && (
            <SpriteSheetOptionsSection
              sheetLayout={state.sheetLayout}
              sheetColumns={state.sheetColumns}
              sheetSpacing={state.sheetSpacing}
              maxColumns={documents.length}
              onChangeLayout={state.setSheetLayout}
              onChangeColumns={state.setSheetColumns}
              onChangeSpacing={state.setSheetSpacing}
            />
          )}

          <ExportFormatOptions
            isIco={state.isIco}
            isJpeg={state.isJpeg}
            supportsQuality={state.supportsQuality}
            scale={state.scale}
            qualityPercent={state.qualityPercent}
            icoSizes={state.icoSizes}
            useBackground={state.useBackground}
            backgroundColor={state.backgroundColor}
            onChangeScale={state.setScale}
            onToggleIcoSize={state.handleToggleIcoSize}
            onChangeQualityPercent={state.setQualityPercent}
            onChangeUseBackground={state.setUseBackground}
            onChangeBackgroundColor={state.setBackgroundColor}
          />

          <label className="field-group">
            <span className="field-label">Filename</span>
            <input
              type="text"
              className="field-input"
              value={state.filename}
              aria-label="Export Filename"
              onChange={(event) => state.handleChangeFilename(event.target.value)}
            />
          </label>

          <ExportMetaBox
            isSpriteSheet={state.isSpriteSheet}
            isAnimatedGif={state.isAnimatedGif}
            isIco={state.isIco}
            effectiveFormat={state.effectiveFormat}
            sourceDimensions={{ width: buffer.width, height: buffer.height }}
            exportDimensions={state.exportDimensions}
            outputWidth={state.outputWidth}
            outputHeight={state.outputHeight}
            wasTrimmedOrPadded={state.wasTrimmedOrPadded}
            spriteSheetResult={state.spriteSheetResult}
            gifFrameCount={state.gifFrameCount}
            gifFps={state.gifFps}
            gifLoopInfinite={state.gifLoopInfinite}
            icoSizes={state.icoSizes}
            optimizedRectCount={state.optimizedRectCount}
            opaquePixelCount={state.opaquePixelCount}
          />
        </div>

        <ExportPreviewPanel
          isSpriteSheet={state.isSpriteSheet}
          isAnimatedGif={state.isAnimatedGif}
          effectiveFormat={state.effectiveFormat}
          previewUrl={state.previewUrl}
          spriteSheetJson={state.spriteSheetJson}
          svgMarkup={state.svgMarkup}
          svgCopyStatus={state.svgCopyStatus}
          jsonCopyStatus={state.jsonCopyStatus}
          onCopySvg={state.handleCopySvg}
          onCopyJson={state.handleCopyJson}
          onDownloadJson={state.handleDownloadSpriteSheetJson}
        />
      </div>

      {state.errorMessage && (
        <p className="validation-error" role="alert">
          {state.errorMessage}
        </p>
      )}
    </Modal>
  );
}
