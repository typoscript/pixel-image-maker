import { MAX_BRUSH_SIZE, MIN_BRUSH_SIZE } from '../../types';
import type {
  DrawingTool,
  SelectionShape,
  ShadeMode,
  ShapeFillMode,
} from '../../types';
import {
  DitherIcon,
  FilledShapeIcon,
  OutlineShapeIcon,
  PixelPerfectIcon,
  SelectionEllipseIcon,
  SelectionRectIcon,
  WandIcon,
} from '../icons';

export interface ContextualToolOptionsProps {
  activeTool: DrawingTool;
  brushSize: number;
  pixelPerfect: boolean;
  ditherMode: boolean;
  shadeMode: ShadeMode;
  shadeHueShift: boolean;
  shapeFillMode: ShapeFillMode;
  selectionShape: SelectionShape;
  contiguous: boolean;
  onChangeBrushSize: (size: number) => void;
  onTogglePixelPerfect: () => void;
  onToggleDitherMode: () => void;
  onChangeShadeMode: (mode: ShadeMode) => void;
  onToggleShadeHueShift: () => void;
  onChangeShapeFillMode: (mode: ShapeFillMode) => void;
  onChangeSelectionShape: (shape: SelectionShape) => void;
  onToggleContiguous: () => void;
}

/**
 * Contextual sub-options rendered beside the primary drawing tool buttons:
 * Brush Size / Pixel-Perfect / Dither / Shade options, Selection mask shapes,
 * or Outline/Filled shape modes.
 */
export function ContextualToolOptions({
  activeTool,
  brushSize,
  pixelPerfect,
  ditherMode,
  shadeMode,
  shadeHueShift,
  shapeFillMode,
  selectionShape,
  contiguous,
  onChangeBrushSize,
  onTogglePixelPerfect,
  onToggleDitherMode,
  onChangeShadeMode,
  onToggleShadeHueShift,
  onChangeShapeFillMode,
  onChangeSelectionShape,
  onToggleContiguous,
}: ContextualToolOptionsProps) {
  const showBrushOptions =
    activeTool === 'pencil' || activeTool === 'eraser' || activeTool === 'shade';
  const showShapeFillOptions =
    activeTool === 'rectangle' || activeTool === 'ellipse';
  const isPixelPerfectActive =
    activeTool === 'pencil' && pixelPerfect && brushSize === 1 && !ditherMode;

  return (
    <>
      {showBrushOptions && (
        <div className="toolbar-group" role="group" aria-label="Brush Options">
          <button
            type="button"
            className="toolbar-btn toolbar-icon-btn"
            disabled={brushSize <= MIN_BRUSH_SIZE}
            title="Decrease Brush Size (,)"
            aria-label="Decrease Brush Size"
            onClick={() => onChangeBrushSize(brushSize - 1)}
          >
            -
          </button>
          <span
            className="brush-size-readout"
            title="Brush Size (1-8 px) - Use , / . keys to adjust"
          >
            {brushSize}px
          </span>
          <button
            type="button"
            className="toolbar-btn toolbar-icon-btn"
            disabled={brushSize >= MAX_BRUSH_SIZE}
            title="Increase Brush Size (.)"
            aria-label="Increase Brush Size"
            onClick={() => onChangeBrushSize(brushSize + 1)}
          >
            +
          </button>
          {activeTool === 'pencil' && (
            <>
              <button
                type="button"
                className={`toolbar-btn ${isPixelPerfectActive ? 'is-active' : ''}`}
                aria-pressed={isPixelPerfectActive}
                title="Pixel-Perfect Mode (P) - Removes L-shaped corner doubles on 1px diagonal strokes"
                onClick={onTogglePixelPerfect}
              >
                <PixelPerfectIcon />
                <span>Pixel-Perfect</span>
                <kbd className="toolbar-kbd">P</kbd>
              </button>
              <button
                type="button"
                className={`toolbar-btn ${ditherMode ? 'is-active' : ''}`}
                aria-pressed={ditherMode}
                title="2x2 Dither Mode (D) - Paints a 50% checkerboard pattern for smooth pixel gradients"
                onClick={onToggleDitherMode}
              >
                <DitherIcon />
                <span>Dither</span>
                <kbd className="toolbar-kbd">D</kbd>
              </button>
            </>
          )}
          {activeTool === 'shade' && (
            <>
              <button
                type="button"
                className={`toolbar-btn ${shadeMode === 'darken' ? 'is-active' : ''}`}
                aria-pressed={shadeMode === 'darken'}
                title="Darken pixels for shadows (Hold Alt while dragging to Lighten)"
                onClick={() => onChangeShadeMode('darken')}
              >
                <span>Darken</span>
              </button>
              <button
                type="button"
                className={`toolbar-btn ${shadeMode === 'lighten' ? 'is-active' : ''}`}
                aria-pressed={shadeMode === 'lighten'}
                title="Lighten pixels for highlights (Hold Alt while dragging to Darken)"
                onClick={() => onChangeShadeMode('lighten')}
              >
                <span>Lighten</span>
              </button>
              <button
                type="button"
                className={`toolbar-btn ${shadeHueShift ? 'is-active' : ''}`}
                aria-pressed={shadeHueShift}
                title="Hue Shift - Shifts highlights warmer toward yellow and shadows cooler toward indigo"
                onClick={onToggleShadeHueShift}
              >
                <span>Hue Shift</span>
              </button>
              <button
                type="button"
                className={`toolbar-btn ${ditherMode ? 'is-active' : ''}`}
                aria-pressed={ditherMode}
                title="2x2 Dither Mode (D) - Shades in a 50% checkerboard pattern"
                onClick={onToggleDitherMode}
              >
                <span>Dither</span>
                <kbd className="toolbar-kbd">D</kbd>
              </button>
            </>
          )}
        </div>
      )}

      {activeTool === 'fill' && (
        <div
          className="toolbar-group"
          role="group"
          aria-label="Flood Fill Options"
        >
          <button
            type="button"
            className={`toolbar-btn ${contiguous ? 'is-active' : ''}`}
            aria-pressed={contiguous}
            title={
              contiguous
                ? 'Contiguous ON - Fills adjacent connected pixels only (click to switch to Global Fill)'
                : 'Contiguous OFF (Global) - Replaces all matching pixels across the entire active layer'
            }
            onClick={onToggleContiguous}
          >
            <span>{contiguous ? 'Contiguous' : 'Global Fill'}</span>
          </button>
        </div>
      )}

      {activeTool === 'select' && (
        <div
          className="toolbar-group"
          role="group"
          aria-label="Selection Shape"
          title="Choose Rectangular, Elliptical, or Magic Wand selection mask"
        >
          <button
            type="button"
            className={`toolbar-btn ${selectionShape === 'rectangle' ? 'is-active' : ''}`}
            aria-pressed={selectionShape === 'rectangle'}
            title="Rectangular selection (Hold Shift for square)"
            onClick={() => onChangeSelectionShape('rectangle')}
          >
            <SelectionRectIcon />
            <span>Rect</span>
          </button>
          <button
            type="button"
            className={`toolbar-btn ${selectionShape === 'ellipse' ? 'is-active' : ''}`}
            aria-pressed={selectionShape === 'ellipse'}
            title="Elliptical selection (Hold Shift for circle)"
            onClick={() => onChangeSelectionShape('ellipse')}
          >
            <SelectionEllipseIcon />
            <span>Ellipse</span>
          </button>
          <button
            type="button"
            className={`toolbar-btn ${selectionShape === 'wand' ? 'is-active' : ''}`}
            aria-pressed={selectionShape === 'wand'}
            title="Magic Wand selection - Click a color region (Shift+Click selects entire connected shape)"
            onClick={() => onChangeSelectionShape('wand')}
          >
            <WandIcon />
            <span>Wand</span>
          </button>
          {selectionShape === 'wand' && (
            <button
              type="button"
              className={`toolbar-btn ${contiguous ? 'is-active' : ''}`}
              aria-pressed={contiguous}
              title={
                contiguous
                  ? 'Contiguous ON - Selects adjacent connected pixels only (click for Global Color Select)'
                  : 'Contiguous OFF (Global) - Selects all pixels matching the clicked color across the active layer'
              }
              onClick={onToggleContiguous}
            >
              <span>{contiguous ? 'Contiguous' : 'Global'}</span>
            </button>
          )}
        </div>
      )}

      {showShapeFillOptions && (
        <div
          className="toolbar-group"
          role="group"
          aria-label="Shape Fill Mode"
          title="Choose Outline or Filled mode for Rectangle and Ellipse tools"
        >
          <button
            type="button"
            className={`toolbar-btn ${shapeFillMode === 'outline' ? 'is-active' : ''}`}
            aria-pressed={shapeFillMode === 'outline'}
            title="Draw shape outline only"
            onClick={() => onChangeShapeFillMode('outline')}
          >
            <OutlineShapeIcon />
            <span>Outline</span>
          </button>
          <button
            type="button"
            className={`toolbar-btn ${shapeFillMode === 'filled' ? 'is-active' : ''}`}
            aria-pressed={shapeFillMode === 'filled'}
            title="Draw solid filled shape"
            onClick={() => onChangeShapeFillMode('filled')}
          >
            <FilledShapeIcon />
            <span>Filled</span>
          </button>
        </div>
      )}
    </>
  );
}
