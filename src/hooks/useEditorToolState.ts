import { useCallback, useEffect, useMemo, useState } from 'react';
import { getNextMajorGridInterval } from '../engine/canvasRenderer';
import {
  MAX_RECENT_COLORS,
  isValidHexColor,
  pushRecentColor,
} from '../engine/colorUtils';
import { getNextDitherPattern } from '../engine/dither';
import { clampBrushSize } from '../engine/drawingTools';
import { getNextSymmetryMode } from '../engine/symmetry';
import {
  readLocalStorageJson,
  writeLocalStorageJson,
} from '../utils/localStorage';
import type {
  BrushShape,
  CanvasReferenceOverlay,
  CanvasToolOptions,
  CustomStampBrush,
  DitherPattern,
  DrawingTool,
  FreeTransformAlgorithm,
  GradientDitherMatrix,
  GradientType,
  HexColor,
  MajorGridInterval,
  OutlineConnectivity,
  SelectionCombineMode,
  SelectionShape,
  ShadeMode,
  ShapeFillMode,
  SymmetryMode,
} from '../types';

export interface UseEditorToolStateResult {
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
  activeColor: HexColor;
  secondaryColor: HexColor;
  recentColors: readonly HexColor[];
  showGrid: boolean;
  majorGridInterval: MajorGridInterval;
  onionSkinEnabled: boolean;
  referenceOverlay: CanvasReferenceOverlay | null;
  toolOptions: CanvasToolOptions;
  setActiveTool: (tool: DrawingTool) => void;
  setShapeFillMode: (mode: ShapeFillMode) => void;
  setSelectionShape: (shape: SelectionShape) => void;
  setSelectionCombineMode: (mode: SelectionCombineMode) => void;
  setBrushShape: (shape: BrushShape) => void;
  toggleBrushShape: () => void;
  setCustomBrush: (brush: CustomStampBrush | null) => void;
  clearCustomBrush: () => void;
  setShadeMode: (mode: ShadeMode) => void;
  setOutlineColor: (color: HexColor) => void;
  setActiveColor: (color: HexColor) => void;
  setSecondaryColor: (color: HexColor) => void;
  swapColors: () => void;
  resetDefaultColors: () => void;
  recordRecentColor: (color: HexColor) => void;
  setReferenceOverlay: (overlay: CanvasReferenceOverlay | null) => void;
  changeBrushSize: (size: number) => void;
  decreaseBrushSize: () => void;
  increaseBrushSize: () => void;
  togglePixelPerfect: () => void;
  toggleDitherMode: () => void;
  cycleDitherPattern: () => void;
  toggleShadeHueShift: () => void;
  toggleContiguous: () => void;
  setTransformAlgorithm: (algorithm: FreeTransformAlgorithm) => void;
  toggleTransformAlgorithm: () => void;
  setGradientType: (type: GradientType) => void;
  setGradientDither: (matrix: GradientDitherMatrix) => void;
  toggleGradientToTransparent: () => void;
  cycleSymmetryMode: () => void;
  toggleOutlineConnectivity: () => void;
  toggleGrid: () => void;
  cycleMajorGridInterval: () => void;
  toggleOnionSkin: () => void;
  toggleReferenceVisibility: () => void;
}

const RECENT_COLORS_STORAGE_KEY = 'pixel-image-maker:recent-colors:v1';
const DEFAULT_FOREGROUND_COLOR: HexColor = '#6366f1';
const DEFAULT_BACKGROUND_COLOR: HexColor = '#ffffff';

function loadSavedRecentColors(): HexColor[] {
  const fallback: HexColor[] = [DEFAULT_FOREGROUND_COLOR];
  return readLocalStorageJson<HexColor[]>(
    RECENT_COLORS_STORAGE_KEY,
    fallback,
    (parsed) => {
      if (!Array.isArray(parsed)) {
        return null;
      }
      const valid = parsed
        .filter(
          (entry): entry is string =>
            typeof entry === 'string' && isValidHexColor(entry),
        )
        .map((entry) => entry.toLowerCase() as HexColor)
        .slice(0, MAX_RECENT_COLORS);
      return valid.length > 0 ? valid : null;
    },
  );
}

/**
 * Manages active drawing tool, foreground/background color slots, recent color history,
 * brush & shading modifiers, shape/selection options, mirror symmetry, outline settings,
 * grid visibility, and tracing reference overlay state.
 */
export function useEditorToolState(): UseEditorToolStateResult {
  const [activeTool, setActiveTool] = useState<DrawingTool>('pencil');
  const [brushSize, setBrushSize] = useState<number>(1);
  const [brushShape, setBrushShape] = useState<BrushShape>('square');
  const [customBrush, setCustomBrush] = useState<CustomStampBrush | null>(null);
  const [pixelPerfect, setPixelPerfect] = useState<boolean>(false);
  const [ditherMode, setDitherMode] = useState<boolean>(false);
  const [ditherPattern, setDitherPattern] = useState<DitherPattern>('bayer2x2');
  const [shadeMode, setShadeMode] = useState<ShadeMode>('darken');
  const [shadeHueShift, setShadeHueShift] = useState<boolean>(true);
  const [shapeFillMode, setShapeFillMode] = useState<ShapeFillMode>('outline');
  const [selectionShape, setSelectionShape] = useState<SelectionShape>('rectangle');
  const [selectionCombineMode, setSelectionCombineMode] =
    useState<SelectionCombineMode>('replace');
  const [contiguous, setContiguous] = useState<boolean>(true);
  const [transformAlgorithm, setTransformAlgorithm] =
    useState<FreeTransformAlgorithm>('rotsprite');
  const [gradientType, setGradientType] = useState<GradientType>('linear');
  const [gradientDither, setGradientDither] =
    useState<GradientDitherMatrix>('bayer4x4');
  const [gradientToTransparent, setGradientToTransparent] =
    useState<boolean>(false);
  const [symmetryMode, setSymmetryMode] = useState<SymmetryMode>('none');
  const [outlineColor, setOutlineColor] = useState<HexColor>('#000000');
  const [outlineConnectivity, setOutlineConnectivity] =
    useState<OutlineConnectivity>('4-way');
  const [activeColor, setActiveColor] = useState<HexColor>(DEFAULT_FOREGROUND_COLOR);
  const [secondaryColor, setSecondaryColor] = useState<HexColor>(
    DEFAULT_BACKGROUND_COLOR,
  );
  const [recentColors, setRecentColors] = useState<HexColor[]>(loadSavedRecentColors);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [majorGridInterval, setMajorGridInterval] =
    useState<MajorGridInterval>(0);
  const [onionSkinEnabled, setOnionSkinEnabled] = useState<boolean>(false);
  const [referenceOverlay, setReferenceOverlay] =
    useState<CanvasReferenceOverlay | null>(null);

  useEffect(() => {
    writeLocalStorageJson(RECENT_COLORS_STORAGE_KEY, recentColors);
  }, [recentColors]);

  const toolOptions = useMemo<CanvasToolOptions>(
    () => ({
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
      activeColor,
      secondaryColor,
      showGrid,
      majorGridInterval,
      referenceOverlay,
    }),
    [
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
      activeColor,
      secondaryColor,
      showGrid,
      majorGridInterval,
      referenceOverlay,
    ],
  );

  const recordRecentColor = useCallback((color: HexColor) => {
    setRecentColors((prev) => pushRecentColor(prev, color, MAX_RECENT_COLORS));
  }, []);

  const swapColors = useCallback(() => {
    setActiveColor(secondaryColor);
    setSecondaryColor(activeColor);
  }, [activeColor, secondaryColor]);

  const resetDefaultColors = useCallback(() => {
    setActiveColor('#000000');
    setSecondaryColor('#ffffff');
    setRecentColors((prev) => pushRecentColor(prev, '#000000', MAX_RECENT_COLORS));
  }, []);

  const changeBrushSize = useCallback((nextSize: number) => {
    setBrushSize(clampBrushSize(nextSize));
  }, []);

  const decreaseBrushSize = useCallback(() => {
    setBrushSize((prev) => clampBrushSize(prev - 1));
  }, []);

  const increaseBrushSize = useCallback(() => {
    setBrushSize((prev) => clampBrushSize(prev + 1));
  }, []);

  const toggleBrushShape = useCallback(() => {
    setBrushShape((prev) => (prev === 'square' ? 'circle' : 'square'));
  }, []);

  const clearCustomBrush = useCallback(() => {
    setCustomBrush(null);
  }, []);

  const togglePixelPerfect = useCallback(() => {
    setPixelPerfect((prev) => {
      const next = !prev;
      if (next) {
        setBrushSize(1);
        setDitherMode(false);
      }
      return next;
    });
  }, []);

  const toggleDitherMode = useCallback(() => {
    setDitherMode((prev) => !prev);
  }, []);

  const cycleDitherPattern = useCallback(() => {
    setDitherPattern((prev) => getNextDitherPattern(prev));
  }, []);

  const toggleShadeHueShift = useCallback(() => {
    setShadeHueShift((prev) => !prev);
  }, []);

  const toggleContiguous = useCallback(() => {
    setContiguous((prev) => !prev);
  }, []);

  const toggleTransformAlgorithm = useCallback(() => {
    setTransformAlgorithm((prev) =>
      prev === 'rotsprite' ? 'nearest' : 'rotsprite',
    );
  }, []);

  const toggleGradientToTransparent = useCallback(() => {
    setGradientToTransparent((prev) => !prev);
  }, []);

  const cycleSymmetryMode = useCallback(() => {
    setSymmetryMode((prev) => getNextSymmetryMode(prev));
  }, []);

  const toggleOutlineConnectivity = useCallback(() => {
    setOutlineConnectivity((prev) => (prev === '4-way' ? '8-way' : '4-way'));
  }, []);

  const toggleGrid = useCallback(() => {
    setShowGrid((prev) => !prev);
  }, []);

  const cycleMajorGridInterval = useCallback(() => {
    setMajorGridInterval((prev) => getNextMajorGridInterval(prev));
  }, []);

  const toggleOnionSkin = useCallback(() => {
    setOnionSkinEnabled((prev) => !prev);
  }, []);

  const toggleReferenceVisibility = useCallback(() => {
    setReferenceOverlay((prev) =>
      prev ? { ...prev, visible: !prev.visible } : null,
    );
  }, []);

  return {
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
    activeColor,
    secondaryColor,
    recentColors,
    showGrid,
    majorGridInterval,
    onionSkinEnabled,
    referenceOverlay,
    toolOptions,
    setActiveTool,
    setShapeFillMode,
    setSelectionShape,
    setSelectionCombineMode,
    setBrushShape,
    toggleBrushShape,
    setCustomBrush,
    clearCustomBrush,
    setShadeMode,
    setOutlineColor,
    setActiveColor,
    setSecondaryColor,
    swapColors,
    resetDefaultColors,
    recordRecentColor,
    setReferenceOverlay,
    changeBrushSize,
    decreaseBrushSize,
    increaseBrushSize,
    togglePixelPerfect,
    toggleDitherMode,
    cycleDitherPattern,
    toggleShadeHueShift,
    toggleContiguous,
    setTransformAlgorithm,
    toggleTransformAlgorithm,
    setGradientType,
    setGradientDither,
    toggleGradientToTransparent,
    cycleSymmetryMode,
    toggleOutlineConnectivity,
    toggleGrid,
    cycleMajorGridInterval,
    toggleOnionSkin,
    toggleReferenceVisibility,
  };
}
