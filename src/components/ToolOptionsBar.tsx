import { TOOL_DEFINITIONS } from '../constants/toolDefinitions';
import type {
  DitherPattern,
  DrawingTool,
  FreeTransformAlgorithm,
  GradientDitherMatrix,
  GradientType,
  HexColor,
  OutlineConnectivity,
  SelectionShape,
  ShadeMode,
  ShapeFillMode,
  SymmetryMode,
  TransformAction,
} from '../types';
import { CanvasTransformControls } from './toolbar/CanvasTransformControls';
import { ContextualToolOptions } from './toolbar/ContextualToolOptions';

export interface ToolOptionsBarProps {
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
  symmetryMode: SymmetryMode;
  outlineColor: HexColor;
  outlineConnectivity: OutlineConnectivity;
  canApplyAutoOutline: boolean;
  canTransform: boolean;
  canAdjustColor: boolean;
  hasSelection: boolean;
  onSelectTool: (tool: DrawingTool) => void;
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
  onCycleSymmetryMode: () => void;
  onTransform: (action: TransformAction) => void;
  onOpenFreeTransform: () => void;
  onCropToSelection: () => void;
  onOpenAdjustColor: () => void;
  onChangeOutlineColor: (color: HexColor) => void;
  onApplyAutoOutline: () => void;
  onToggleOutlineConnectivity: () => void;
}

/**
 * Secondary pixel-editing toolbar placed below the app header.
 * Groups drawing & shape tools, contextual sub-options (brush / selection / shape fill),
 * mirror symmetry, flip/rotate transforms, HSL adjustment, and auto-outline controls.
 */
export function ToolOptionsBar({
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
  symmetryMode,
  outlineColor,
  outlineConnectivity,
  canApplyAutoOutline,
  canTransform,
  canAdjustColor,
  hasSelection,
  onSelectTool,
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
  onCycleSymmetryMode,
  onTransform,
  onOpenFreeTransform,
  onCropToSelection,
  onOpenAdjustColor,
  onChangeOutlineColor,
  onApplyAutoOutline,
  onToggleOutlineConnectivity,
}: ToolOptionsBarProps) {
  return (
    <section className="tool-options-bar" aria-label="Drawing Tools and Options">
      <div className="tool-options-left">
        <div className="toolbar-group" role="group" aria-label="Drawing Tools">
          {TOOL_DEFINITIONS.map((tool) => {
            const isActive = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                className={`toolbar-btn ${isActive ? 'is-active' : ''}`}
                aria-pressed={isActive}
                title={tool.tooltip}
                onClick={() => onSelectTool(tool.id)}
              >
                {tool.icon}
                <span>{tool.label}</span>
                <kbd className="toolbar-kbd">{tool.shortcut}</kbd>
              </button>
            );
          })}
        </div>

        <ContextualToolOptions
          activeTool={activeTool}
          brushSize={brushSize}
          pixelPerfect={pixelPerfect}
          ditherMode={ditherMode}
          ditherPattern={ditherPattern}
          shadeMode={shadeMode}
          shadeHueShift={shadeHueShift}
          shapeFillMode={shapeFillMode}
          selectionShape={selectionShape}
          contiguous={contiguous}
          transformAlgorithm={transformAlgorithm}
          gradientType={gradientType}
          gradientDither={gradientDither}
          gradientToTransparent={gradientToTransparent}
          onChangeBrushSize={onChangeBrushSize}
          onTogglePixelPerfect={onTogglePixelPerfect}
          onToggleDitherMode={onToggleDitherMode}
          onCycleDitherPattern={onCycleDitherPattern}
          onChangeShadeMode={onChangeShadeMode}
          onToggleShadeHueShift={onToggleShadeHueShift}
          onChangeShapeFillMode={onChangeShapeFillMode}
          onChangeSelectionShape={onChangeSelectionShape}
          onToggleContiguous={onToggleContiguous}
          onToggleTransformAlgorithm={onToggleTransformAlgorithm}
          onChangeGradientType={onChangeGradientType}
          onChangeGradientDither={onChangeGradientDither}
          onToggleGradientToTransparent={onToggleGradientToTransparent}
        />
      </div>

      <CanvasTransformControls
        symmetryMode={symmetryMode}
        outlineColor={outlineColor}
        outlineConnectivity={outlineConnectivity}
        canApplyAutoOutline={canApplyAutoOutline}
        canTransform={canTransform}
        canAdjustColor={canAdjustColor}
        hasSelection={hasSelection}
        onCycleSymmetryMode={onCycleSymmetryMode}
        onTransform={onTransform}
        onOpenFreeTransform={onOpenFreeTransform}
        onCropToSelection={onCropToSelection}
        onOpenAdjustColor={onOpenAdjustColor}
        onChangeOutlineColor={onChangeOutlineColor}
        onApplyAutoOutline={onApplyAutoOutline}
        onToggleOutlineConnectivity={onToggleOutlineConnectivity}
      />
    </section>
  );
}
