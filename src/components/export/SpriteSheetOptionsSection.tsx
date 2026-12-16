import type { SpriteSheetLayout } from '../../engine/exportTransforms';
import { SPACING_CHOICES } from './exportModalUtils';

export interface SpriteSheetOptionsSectionProps {
  sheetLayout: SpriteSheetLayout;
  sheetColumns: number;
  sheetSpacing: number;
  maxColumns: number;
  onChangeLayout: (layout: SpriteSheetLayout) => void;
  onChangeColumns: (columns: number) => void;
  onChangeSpacing: (spacing: number) => void;
}

/**
 * Sprite Sheet layout mode (`Strip`/`Grid`), column count, and cell spacing controls.
 */
export function SpriteSheetOptionsSection({
  sheetLayout,
  sheetColumns,
  sheetSpacing,
  maxColumns,
  onChangeLayout,
  onChangeColumns,
  onChangeSpacing,
}: SpriteSheetOptionsSectionProps) {
  return (
    <div className="export-sheet-box" aria-label="Sprite Sheet Layout">
      <div className="field-group">
        <span className="field-label">Sheet Layout</span>
        <div className="export-sheet-row">
          <div
            className="segmented-control"
            role="group"
            aria-label="Sheet Layout Mode"
          >
            <button
              type="button"
              className={`segmented-btn ${sheetLayout === 'strip' ? 'is-active' : ''}`}
              aria-pressed={sheetLayout === 'strip'}
              onClick={() => onChangeLayout('strip')}
            >
              Strip
            </button>
            <button
              type="button"
              className={`segmented-btn ${sheetLayout === 'grid' ? 'is-active' : ''}`}
              aria-pressed={sheetLayout === 'grid'}
              onClick={() => onChangeLayout('grid')}
            >
              Grid
            </button>
          </div>

          {sheetLayout === 'grid' && (
            <label className="export-cols-control">
              <span className="field-label">Cols</span>
              <input
                type="number"
                className="field-input export-cols-input"
                min={1}
                max={Math.max(1, maxColumns)}
                value={sheetColumns}
                aria-label="Sprite Sheet Columns"
                onChange={(event) => {
                  const parsed = Number.parseInt(event.target.value, 10);
                  if (Number.isFinite(parsed)) {
                    onChangeColumns(Math.max(1, Math.min(maxColumns, parsed)));
                  }
                }}
              />
            </label>
          )}
        </div>
      </div>

      <div className="field-group">
        <span className="field-label">Cell Spacing</span>
        <div
          className="scale-grid"
          role="group"
          aria-label="Sprite Sheet Spacing"
        >
          {SPACING_CHOICES.map((gap) => (
            <button
              key={gap}
              type="button"
              className={`preset-btn ${sheetSpacing === gap ? 'is-active' : ''}`}
              aria-pressed={sheetSpacing === gap}
              onClick={() => onChangeSpacing(gap)}
            >
              {gap}px
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
