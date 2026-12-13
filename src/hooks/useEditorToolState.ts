import { useCallback, useMemo, useState } from 'react';
import { getNextMajorGridInterval } from '../engine/canvasRenderer';
import { clampBrushSize } from '../engine/drawingTools';
import { getNextSymmetryMode } from '../engine/symmetry';
import type {
  CanvasReferenceOverlay,
  CanvasToolOptions,
  DrawingTool,
  HexColor,
  MajorGridInterval,
  OutlineConnectivity,
  SelectionShape,
  ShadeMode,
  ShapeFillMode,
  SymmetryMode,
} from '../types';

export interface UseEditorToolStateResult {
  activeTool: DrawingTool;
  brushSize: number;
  pixelPerfect: boolean;
  ditherMode: boolean;
  shadeMode: ShadeMode;
  shadeHueShift: boolean;
  shapeFillMode: ShapeFillMode;
  selectionShape: SelectionShape;
  symmetryMode: SymmetryMode;
  outlineColor: HexColor;
  outlineConnectivity: OutlineConnectivity;
  activeColor: HexColor;
  showGrid: boolean;
  majorGridInterval: MajorGridInterval;
  referenceOverlay: CanvasReferenceOverlay | null;
  toolOptions: CanvasToolOptions;
  setActiveTool: (tool: DrawingTool) => void;
  setShapeFillMode: (mode: ShapeFillMode) => void;
  setSelectionShape: (shape: SelectionShape) => void;
  setShadeMode: (mode: ShadeMode) => void;
  setOutlineColor: (color: HexColor) => void;
  setActiveColor: (color: HexColor) => void;
  setReferenceOverlay: (overlay: CanvasReferenceOverlay | null) => void;
  changeBrushSize: (size: number) => void;
  decreaseBrushSize: () => void;
  increaseBrushSize: () => void;
  togglePixelPerfect: () => void;
  toggleDitherMode: () => void;
  toggleShadeHueShift: () => void;
  cycleSymmetryMode: () => void;
  toggleOutlineConnectivity: () => void;
  toggleGrid: () => void;
  cycleMajorGridInterval: () => void;
  toggleReferenceVisibility: () => void;
}

/**
 * Manages active drawing tool, brush & shading modifiers, shape/selection options,
 * mirror symmetry, outline settings, grid visibility, and tracing reference overlay state.
 */
export function useEditorToolState(): UseEditorToolStateResult {
  const [activeTool, setActiveTool] = useState<DrawingTool>('pencil');
  const [brushSize, setBrushSize] = useState<number>(1);
  const [pixelPerfect, setPixelPerfect] = useState<boolean>(false);
  const [ditherMode, setDitherMode] = useState<boolean>(false);
  const [shadeMode, setShadeMode] = useState<ShadeMode>('darken');
  const [shadeHueShift, setShadeHueShift] = useState<boolean>(true);
  const [shapeFillMode, setShapeFillMode] = useState<ShapeFillMode>('outline');
  const [selectionShape, setSelectionShape] = useState<SelectionShape>('rectangle');
  const [symmetryMode, setSymmetryMode] = useState<SymmetryMode>('none');
  const [outlineColor, setOutlineColor] = useState<HexColor>('#000000');
  const [outlineConnectivity, setOutlineConnectivity] =
    useState<OutlineConnectivity>('4-way');
  const [activeColor, setActiveColor] = useState<HexColor>('#6366f1');
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [majorGridInterval, setMajorGridInterval] =
    useState<MajorGridInterval>(0);
  const [referenceOverlay, setReferenceOverlay] =
    useState<CanvasReferenceOverlay | null>(null);

  const toolOptions = useMemo<CanvasToolOptions>(
    () => ({
      activeTool,
      brushSize,
      pixelPerfect,
      ditherMode,
      shadeMode,
      shadeHueShift,
      shapeFillMode,
      selectionShape,
      symmetryMode,
      activeColor,
      showGrid,
      majorGridInterval,
      referenceOverlay,
    }),
    [
      activeTool,
      brushSize,
      pixelPerfect,
      ditherMode,
      shadeMode,
      shadeHueShift,
      shapeFillMode,
      selectionShape,
      symmetryMode,
      activeColor,
      showGrid,
      majorGridInterval,
      referenceOverlay,
    ],
  );

  const changeBrushSize = useCallback((nextSize: number) => {
    setBrushSize(clampBrushSize(nextSize));
  }, []);

  const decreaseBrushSize = useCallback(() => {
    setBrushSize((prev) => clampBrushSize(prev - 1));
  }, []);

  const increaseBrushSize = useCallback(() => {
    setBrushSize((prev) => clampBrushSize(prev + 1));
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

  const toggleShadeHueShift = useCallback(() => {
    setShadeHueShift((prev) => !prev);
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

  const toggleReferenceVisibility = useCallback(() => {
    setReferenceOverlay((prev) =>
      prev ? { ...prev, visible: !prev.visible } : null,
    );
  }, []);

  return {
    activeTool,
    brushSize,
    pixelPerfect,
    ditherMode,
    shadeMode,
    shadeHueShift,
    shapeFillMode,
    selectionShape,
    symmetryMode,
    outlineColor,
    outlineConnectivity,
    activeColor,
    showGrid,
    majorGridInterval,
    referenceOverlay,
    toolOptions,
    setActiveTool,
    setShapeFillMode,
    setSelectionShape,
    setShadeMode,
    setOutlineColor,
    setActiveColor,
    setReferenceOverlay,
    changeBrushSize,
    decreaseBrushSize,
    increaseBrushSize,
    togglePixelPerfect,
    toggleDitherMode,
    toggleShadeHueShift,
    cycleSymmetryMode,
    toggleOutlineConnectivity,
    toggleGrid,
    cycleMajorGridInterval,
    toggleReferenceVisibility,
  };
}
