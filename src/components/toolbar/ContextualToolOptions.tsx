import { MAX_BRUSH_SIZE, MIN_BRUSH_SIZE } from '../../types';
import type {
  DitherPattern,
  DrawingTool,
  FreeTransformAlgorithm,
  GradientDitherMatrix,
  GradientType,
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

const DITHER_PATTERN_LABELS: Record<DitherPattern, string> = {
  bayer2x2: '2x2',
  'bayer4x4-25': '4x4 25%',
  'bayer4x4-50': '4x4 50%',
  'bayer4x4-75': '4x4 75%',
};

export interface ContextualToolOptionsProps {
  activeTool: DrawingTool;
  brushSize: number;
  pixelPerfect: boolean;
  ditherMode: boolean;
  ditherPattern: DitherPattern;
  shadeMode: ShadeMode;
  shadeHueShift: boolean;
  shapeFillMode: ShapeFillMode;
  selectionShape: SelectionShape;
  contiguous: boolean;
  transformAlgorithm: FreeTransformAlgorithm;
  gradientType: GradientType;
  gradientDither: GradientDitherMatrix;
  gradientToTransparent: boolean;
  onChangeBrushSize: (size: number) => void;
  onTogglePixelPerfect: () => void;
  onToggleDitherMode: () => void;
  onCycleDitherPattern: () => void;
  onChangeShadeMode: (mode: ShadeMode) => void;
  onToggleShadeHueShift: () => void;
  onChangeShapeFillMode: (mode: ShapeFillMode) => void;
  onChangeSelectionShape: (shape: SelectionShape) => void;
  onToggleContiguous: () => void;
  onToggleTransformAlgorithm: () => void;
  onChangeGradientType: (type: GradientType) => void;
  onChangeGradientDither: (matrix: GradientDitherMatrix) => void;
  onToggleGradientToTransparent: () => void;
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
  ditherPattern,
  shadeMode,
  shadeHueShift,
  shapeFillMode,
  selectionShape,
  contiguous,
  transformAlgorithm,
  gradientType,
  gradientDither,
  gradientToTransparent,
  onChangeBrushSize,
  onTogglePixelPerfect,
  onToggleDitherMode,
  onCycleDitherPattern,
  onChangeShadeMode,
  onToggleShadeHueShift,
  onChangeShapeFillMode,
  onChangeSelectionShape,
  onToggleContiguous,
  onToggleTransformAlgorithm,
  onChangeGradientType,
  onChangeGradientDither,
  onToggleGradientToTransparent,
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
                title="Ordered Dither Mode (D) - Paints with 2x2 or 4x4 Bayer texture patterns"
                onClick={onToggleDitherMode}
              >
                <DitherIcon />
                <span>Dither</span>
                <kbd className="toolbar-kbd">D</kbd>
              </button>
              {ditherMode && (
                <button
                  type="button"
                  className="toolbar-btn toolbar-toggle-pill is-active"
                  title="Cycle Dither Matrix (2x2 -> 4x4 25% -> 4x4 50% -> 4x4 75%)"
                  aria-label={`Dither pattern ${DITHER_PATTERN_LABELS[ditherPattern]}, click to cycle`}
                  onClick={onCycleDitherPattern}
                >
                  {DITHER_PATTERN_LABELS[ditherPattern]}
                </button>
              )}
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
                title="Ordered Dither Mode (D) - Shades with 2x2 or 4x4 Bayer patterns"
                onClick={onToggleDitherMode}
              >
                <span>Dither</span>
                <kbd className="toolbar-kbd">D</kbd>
              </button>
              {ditherMode && (
                <button
                  type="button"
                  className="toolbar-btn toolbar-toggle-pill is-active"
                  title="Cycle Dither Matrix (2x2 -> 4x4 25% -> 4x4 50% -> 4x4 75%)"
                  aria-label={`Dither pattern ${DITHER_PATTERN_LABELS[ditherPattern]}, click to cycle`}
                  onClick={onCycleDitherPattern}
                >
                  {DITHER_PATTERN_LABELS[ditherPattern]}
                </button>
              )}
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

      {activeTool === 'gradient' && (
        <div
          className="toolbar-group"
          role="group"
          aria-label="Gradient Options"
        >
          <button
            type="button"
            className={`toolbar-btn ${gradientType === 'linear' ? 'is-active' : ''}`}
            aria-pressed={gradientType === 'linear'}
            title="Linear Gradient - Drag start to end (Hold Shift for 45 deg snap)"
            onClick={() => onChangeGradientType('linear')}
          >
            <span>Linear</span>
          </button>
          <button
            type="button"
            className={`toolbar-btn ${gradientType === 'radial' ? 'is-active' : ''}`}
            aria-pressed={gradientType === 'radial'}
            title="Radial Gradient - Drag center to outer radius"
            onClick={() => onChangeGradientType('radial')}
          >
            <span>Radial</span>
          </button>
          <button
            type="button"
            className={`toolbar-btn ${gradientDither === 'bayer4x4' ? 'is-active' : ''}`}
            aria-pressed={gradientDither === 'bayer4x4'}
            title="4x4 Bayer Ordered Dither (16 smooth pixel-art steps)"
            onClick={() => onChangeGradientDither('bayer4x4')}
          >
            <span>4x4</span>
          </button>
          <button
            type="button"
            className={`toolbar-btn ${gradientDither === 'bayer2x2' ? 'is-active' : ''}`}
            aria-pressed={gradientDither === 'bayer2x2'}
            title="2x2 Bayer Ordered Dither (classic 4-step retro pattern)"
            onClick={() => onChangeGradientDither('bayer2x2')}
          >
            <span>2x2</span>
          </button>
          <button
            type="button"
            className={`toolbar-btn ${gradientDither === 'none' ? 'is-active' : ''}`}
            aria-pressed={gradientDither === 'none'}
            title="Smooth RGB Gradient (no dithering)"
            onClick={() => onChangeGradientDither('none')}
          >
            <span>Smooth</span>
          </button>
          <button
            type="button"
            className={`toolbar-btn ${gradientToTransparent ? 'is-active' : ''}`}
            aria-pressed={gradientToTransparent}
            title={
              gradientToTransparent
                ? 'FG -> Clear: Fades foreground color into transparency without erasing underlying pixels'
                : 'FG -> BG: Blends from foreground color to background color (click for FG -> Clear)'
            }
            onClick={onToggleGradientToTransparent}
          >
            <span>{gradientToTransparent ? 'FG→Clear' : 'FG→BG'}</span>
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
          <button
            type="button"
            className={`toolbar-btn toolbar-toggle-pill ${transformAlgorithm === 'rotsprite' ? 'is-active' : ''}`}
            aria-pressed={transformAlgorithm === 'rotsprite'}
            title={
              transformAlgorithm === 'rotsprite'
                ? 'Rotation Mode: RotSprite (8x Scale2x EPX for crisp pixel-art angles) - Click for Nearest-Neighbor'
                : 'Rotation Mode: Nearest-Neighbor (raw rotation) - Click for RotSprite'
            }
            onClick={onToggleTransformAlgorithm}
          >
            <span>{transformAlgorithm === 'rotsprite' ? 'RotSprite' : 'Nearest'}</span>
          </button>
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
