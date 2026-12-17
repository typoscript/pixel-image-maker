import { TOOL_DEFINITIONS } from '../constants/toolDefinitions';
import type {
  BrushShape,
  CustomStampBrush,
  DitherPattern,
  DrawingTool,
  FreeTransformAlgorithm,
  GradientDitherMatrix,
  GradientType,
  HexColor,
  OutlineConnectivity,
  SelectionCombineMode,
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
  brushShape: BrushShape;
  customBrush: CustomStampBrush | null;
  pixelPerfect: boolean;
  ditherMode: boolean;
  ditherPattern: DitherPattern;
  shadeMode: ShadeMode;
  shadeHueShift: boolean;
  shapeFillMode: ShapeFillMode;
  selectionShape: SelectionShape;
  selectionCombineMode: SelectionCombineMode;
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
  onToggleBrushShape: () => void;
  onClearCustomBrush: () => void;
  onTogglePixelPerfect: () => void;
  onToggleDitherMode: () => void;
  onCycleDitherPattern: () => void;
  onChangeShadeMode: (mode: ShadeMode) => void;
  onToggleShadeHueShift: () => void;
  onChangeShapeFillMode: (mode: ShapeFillMode) => void;
  onChangeSelectionShape: (shape: SelectionShape) => void;
  onChangeSelectionCombineMode: (mode: SelectionCombineMode) => void;
  onInvertSelection: () => void;
  onCaptureBrushFromSelection: () => void;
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
  brushShape,
  customBrush,
  pixelPerfect,
  ditherMode,
  ditherPattern,
  shadeMode,
  shadeHueShift,
  shapeFillMode,
  selectionShape,
  selectionCombineMode,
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
  onToggleBrushShape,
  onClearCustomBrush,
  onTogglePixelPerfect,
  onToggleDitherMode,
  onCycleDitherPattern,
  onChangeShadeMode,
  onToggleShadeHueShift,
  onChangeShapeFillMode,
  onChangeSelectionShape,
  onChangeSelectionCombineMode,
  onInvertSelection,
  onCaptureBrushFromSelection,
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
          brushShape={brushShape}
          customBrush={customBrush}
          pixelPerfect={pixelPerfect}
          ditherMode={ditherMode}
          ditherPattern={ditherPattern}
          shadeMode={shadeMode}
          shadeHueShift={shadeHueShift}
          shapeFillMode={shapeFillMode}
          selectionShape={selectionShape}
          selectionCombineMode={selectionCombineMode}
          hasSelection={hasSelection}
          contiguous={contiguous}
          transformAlgorithm={transformAlgorithm}
          gradientType={gradientType}
          gradientDither={gradientDither}
          gradientToTransparent={gradientToTransparent}
          onChangeBrushSize={onChangeBrushSize}
          onToggleBrushShape={onToggleBrushShape}
          onClearCustomBrush={onClearCustomBrush}
          onTogglePixelPerfect={onTogglePixelPerfect}
          onToggleDitherMode={onToggleDitherMode}
          onCycleDitherPattern={onCycleDitherPattern}
          onChangeShadeMode={onChangeShadeMode}
          onToggleShadeHueShift={onToggleShadeHueShift}
          onChangeShapeFillMode={onChangeShapeFillMode}
          onChangeSelectionShape={onChangeSelectionShape}
          onChangeSelectionCombineMode={onChangeSelectionCombineMode}
          onInvertSelection={onInvertSelection}
          onCaptureBrushFromSelection={onCaptureBrushFromSelection}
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
