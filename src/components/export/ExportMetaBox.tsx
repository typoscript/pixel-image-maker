import type { SpriteSheetResult } from '../../engine/exportTransforms';
import type { ExportFormat, GridDimensions } from '../../types';

export interface ExportMetaBoxProps {
  isSpriteSheet: boolean;
  isIco: boolean;
  effectiveFormat: ExportFormat;
  sourceDimensions: GridDimensions;
  exportDimensions: GridDimensions;
  outputWidth: number;
  outputHeight: number;
  wasTrimmedOrPadded: boolean;
  spriteSheetResult: SpriteSheetResult | null;
  icoSizes: readonly number[];
  optimizedRectCount: number;
  opaquePixelCount: number;
}

/**
 * Compact summary card displaying output grid dimensions, sprite sheet cell layout,
 * scaled output resolution, and SVG optimization metrics.
 */
export function ExportMetaBox({
  isSpriteSheet,
  isIco,
  effectiveFormat,
  sourceDimensions,
  exportDimensions,
  outputWidth,
  outputHeight,
  wasTrimmedOrPadded,
  spriteSheetResult,
  icoSizes,
  optimizedRectCount,
  opaquePixelCount,
}: ExportMetaBoxProps) {
  return (
    <div className="export-meta-box">
      <div className="export-meta-row">
        <span>{isSpriteSheet ? 'Sheet Grid' : 'Grid Size'}</span>
        <span className="status-mono">
          {exportDimensions.width}x{exportDimensions.height}
          {wasTrimmedOrPadded
            ? ` (from ${sourceDimensions.width}x${sourceDimensions.height})`
            : ''}
        </span>
      </div>
      {isSpriteSheet && spriteSheetResult && (
        <div className="export-meta-row">
          <span>Cells</span>
          <span className="status-mono">
            {spriteSheetResult.frames.length} frames · {spriteSheetResult.columns}x
            {spriteSheetResult.rows} ({spriteSheetResult.cellWidth}x
            {spriteSheetResult.cellHeight})
          </span>
        </div>
      )}
      <div className="export-meta-row">
        <span>{isIco ? 'ICO Frames' : 'Output Resolution'}</span>
        <span className="status-mono">
          {isIco
            ? icoSizes.map((size) => `${size}px`).join(', ')
            : `${outputWidth}x${outputHeight} px`}
        </span>
      </div>
      {effectiveFormat === 'svg' && (
        <div className="export-meta-row">
          <span>Merged SVG Rects</span>
          <span className="status-mono">
            {optimizedRectCount} / {opaquePixelCount} px
          </span>
        </div>
      )}
    </div>
  );
}
