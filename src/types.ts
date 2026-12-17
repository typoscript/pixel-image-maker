/**
 * Core domain types and interfaces shared between the graphics engine and UI layer.
 * Keep this module framework-agnostic (zero React dependencies).
 */

/** Minimum supported canvas width and height in pixels. */
export const MIN_GRID_SIZE = 8;

/** Maximum supported canvas width and height in pixels. */
export const MAX_GRID_SIZE = 100;

/** Minimum supported brush width/height in grid pixels. */
export const MIN_BRUSH_SIZE = 1;

/** Maximum supported brush width/height in grid pixels. */
export const MAX_BRUSH_SIZE = 8;

/**
 * Hex color string in `#RRGGBB` format (e.g. `#ff00aa`).
 */
export type HexColor = `#${string}`;

/**
 * Color value for a single pixel cell. `null` represents a transparent pixel.
 */
export type PixelColor = HexColor | null;

/**
 * Integer grid coordinates within a pixel buffer.
 */
export interface GridPoint {
  x: number;
  y: number;
}

/**
 * Dimensions of a pixel art grid (each axis constrained between 8 and 100).
 */
export interface GridDimensions {
  width: number;
  height: number;
}

/**
 * Flat row-major pixel buffer storing `width * height` cells.
 */
export interface PixelBuffer {
  width: number;
  height: number;
  pixels: PixelColor[];
}

/**
 * Interactive shape tools driven by pointer drag (`start` to `end`).
 */
export type ShapeTool = 'line' | 'rectangle' | 'ellipse';

/**
 * Shape mode used by the marquee / lasso / magic-wand selection tool.
 */
export type SelectionShape = 'rectangle' | 'ellipse' | 'lasso' | 'wand';

/**
 * Boolean combination mode applied when creating a new selection over an existing one.
 */
export type SelectionCombineMode = 'replace' | 'add' | 'subtract';

/**
 * Footprint geometry for Pen, Eraser, and Shade brushes (`square` or `circle`).
 */
export type BrushShape = 'square' | 'circle';

/**
 * Multi-color pixel stamp brush captured from an active selection.
 */
export interface CustomStampBrush {
  /** Tight bounding-box width of opaque stamp pixels. */
  width: number;
  /** Tight bounding-box height of opaque stamp pixels. */
  height: number;
  /** Centered integer offsets relative to cursor `(0, 0)`, aligned 1:1 with `pixels`. */
  points: readonly GridPoint[];
  /** Opaque hex colors aligned 1:1 with `points`. */
  pixels: readonly HexColor[];
}

/**
 * Neighbor connectivity mode used by the Auto Outline generator.
 */
export type OutlineConnectivity = '4-way' | '8-way';

/**
 * Direction of the Shading brush tool (`darken` for shadows, `lighten` for highlights).
 */
export type ShadeMode = 'darken' | 'lighten';

/**
 * UI color theme for the editor shell (`dark` or `light`).
 */
export type EditorTheme = 'dark' | 'light';

/**
 * Crisp integer scale multiplier supported by the sidebar Live Preview panel.
 */
export type LivePreviewScale = 1 | 2 | 4 | 8;

/**
 * Supported ordered dither brush patterns for Pen and Shade tools.
 */
export type DitherPattern =
  | 'bayer2x2'
  | 'bayer4x4-25'
  | 'bayer4x4-50'
  | 'bayer4x4-75';

/**
 * Geometry shape of the Pixel Dither Gradient tool.
 */
export type GradientType = 'linear' | 'radial';

/**
 * Ordered dithering matrix applied by the Pixel Dither Gradient tool.
 */
export type GradientDitherMatrix = 'bayer4x4' | 'bayer2x2' | 'none';

/**
 * Available interactive drawing tools.
 */
export type DrawingTool =
  | 'pencil'
  | 'eraser'
  | 'shade'
  | 'fill'
  | 'gradient'
  | 'eyedropper'
  | 'select'
  | ShapeTool;

/**
 * Alias for `DrawingTool`.
 */
export type ToolType = DrawingTool;

/**
 * Fill mode used when rasterizing closed shapes (`rectangle` and `ellipse`).
 */
export type ShapeFillMode = 'outline' | 'filled';

/**
 * Mirror symmetry axis mode applied during drawing, erasing, filling, and shape creation.
 */
export type SymmetryMode = 'none' | 'horizontal' | 'vertical' | 'both';

/**
 * Pixel transformation operation applied to an active selection or active layer.
 */
export type TransformAction = 'flip-h' | 'flip-v' | 'rotate-cw' | 'rotate-ccw';

/**
 * Resampling algorithm used for pixel-art scaling and arbitrary-angle rotation.
 * - `'rotsprite'`: 8x Scale2x (EPX) upscaling before inverse rotation/scaling for clean pixel-art edges.
 * - `'nearest'`: Direct nearest-neighbor sampling.
 */
export type FreeTransformAlgorithm = 'rotsprite' | 'nearest';

/**
 * Interactive bounding-box handle identifier for scaling or rotating an active selection.
 */
export type SelectionHandleId =
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w'
  | 'rotate';

/**
 * Placement mode for an optional tracing reference image overlay on the canvas.
 */
export type ReferenceOverlayPlacement = 'behind' | 'above';

/**
 * Non-destructive tracing reference image overlay rendered on the editing canvas
 * (never baked into pixel buffers or exported files).
 */
export interface CanvasReferenceOverlay {
  image: HTMLImageElement;
  filename: string;
  visible: boolean;
  /** Opacity between `0.05` and `0.9`. */
  opacity: number;
  placement: ReferenceOverlayPlacement;
  fitMode: ImageFitMode;
}

/**
 * Major tile subdivision grid interval in pixels (`0` disables major grid lines).
 */
export type MajorGridInterval = 0 | 4 | 8 | 16;

/**
 * Non-destructive onion-skinning overlay showing adjacent animation frames
 * (previous tab tinted red, next tab tinted blue) behind the active frame.
 */
export interface CanvasOnionSkinOverlay {
  previousBuffer: PixelBuffer | null;
  nextBuffer: PixelBuffer | null;
  /** Base opacity applied to onion-skin ghost frames (`0.05..0.6`, defaults to `0.3`). */
  opacity?: number;
}

/**
 * Shared editor tool and rendering options passed into canvas viewports.
 */
export interface CanvasToolOptions {
  activeTool: DrawingTool;
  brushSize: number;
  /** Brush tip geometry for Pen, Eraser, and Shade (`'square'` or `'circle'`). */
  brushShape?: BrushShape;
  /** Optional multi-color custom stamp brush captured from a selection (used by Pen). */
  customBrush?: CustomStampBrush | null;
  pixelPerfect: boolean;
  ditherMode: boolean;
  /** Ordered dither pattern used by Pen and Shade when `ditherMode` is enabled (defaults to `'bayer2x2'`). */
  ditherPattern?: DitherPattern;
  shadeMode: ShadeMode;
  shadeHueShift: boolean;
  shapeFillMode: ShapeFillMode;
  selectionShape: SelectionShape;
  /** Boolean mode applied when making a new selection (`'replace'`, `'add'`, or `'subtract'`). */
  selectionCombineMode?: SelectionCombineMode;
  /** When `true` (default), Flood Fill and Magic Wand match 4-connected neighbors only; `false` matches globally across the active layer. */
  contiguous?: boolean;
  /** Resampling algorithm used when dragging selection scale/rotate handles (defaults to `'rotsprite'`). */
  transformAlgorithm?: FreeTransformAlgorithm;
  /** Geometry of the Pixel Dither Gradient tool (`'linear'` or `'radial'`). */
  gradientType?: GradientType;
  /** Ordered dithering matrix for the Pixel Dither Gradient tool (`'bayer4x4'`, `'bayer2x2'`, or `'none'`). */
  gradientDither?: GradientDitherMatrix;
  /** When `true`, gradient fades from active foreground color to transparent instead of secondary background color. */
  gradientToTransparent?: boolean;
  symmetryMode: SymmetryMode;
  activeColor: HexColor;
  /** Secondary (Background) hex color used by FG-to-BG gradients. */
  secondaryColor?: HexColor;
  showGrid: boolean;
  majorGridInterval: MajorGridInterval;
  referenceOverlay?: CanvasReferenceOverlay | null;
  onionSkinOverlay?: CanvasOnionSkinOverlay | null;
}

/**
 * Undo/redo history stack containing immutable snapshots of type `T`.
 */
export interface HistoryStack<T> {
  past: T[];
  present: T;
  future: T[];
  maxEntries: number;
}

/**
 * Undo/redo history stack containing immutable pixel buffer snapshots.
 */
export type HistoryState = HistoryStack<PixelBuffer>;

/**
 * Supported W3C separable layer blend modes (sRGB channel-wise compositing).
 */
export type LayerBlendMode = 'normal' | 'multiply' | 'screen' | 'overlay' | 'add';

/** Ordered list of all supported layer blend modes. */
export const LAYER_BLEND_MODES: readonly LayerBlendMode[] = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'add',
];

/**
 * Single pixel layer inside a multi-layer canvas document.
 */
export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  /** When `true`, transparent pixels are protected and only existing opaque pixels can be recolored. */
  alphaLock: boolean;
  /** Opacity between `0` (fully transparent) and `1` (fully opaque). */
  opacity: number;
  /** Separable sRGB blend mode used when compositing this layer over layers beneath it. */
  blendMode: LayerBlendMode;
  buffer: PixelBuffer;
}

/**
 * Ordered stack of layers from bottom (`index 0`) to top (`index layers.length - 1`).
 */
export interface LayerStack {
  width: number;
  height: number;
  layers: Layer[];
  activeLayerId: string;
}

/**
 * Undo/redo history stack containing immutable `LayerStack` snapshots.
 */
export type LayerHistoryState = HistoryStack<LayerStack>;

/**
 * Supported multi-tab animation playback and GIF export directions.
 */
export type AnimationDirection = 'forward' | 'reverse' | 'ping-pong';

/** Minimum per-frame custom animation duration in milliseconds (`20ms` = 2 GIF centiseconds). */
export const MIN_FRAME_DURATION_MS = 20;

/** Maximum per-frame custom animation duration in milliseconds (`5000ms`). */
export const MAX_FRAME_DURATION_MS = 5000;

/**
 * Independent canvas document opened in a workspace tab.
 */
export interface CanvasDocument {
  id: string;
  name: string;
  history: LayerHistoryState;
  zoomIndex: number;
  /** Optional per-frame animation duration override in milliseconds (`20..5000`, `undefined` uses global FPS). */
  frameDurationMs?: number;
}

/** Maximum number of simultaneous split canvas panes allowed in the viewport. */
export const MAX_SPLIT_PANES = 8;

/**
 * Edge drop zone detected while dragging a document tab over a canvas pane.
 */
export type SplitDropZone = 'top' | 'bottom' | 'left' | 'right';

/**
 * Split orientation for a group of sibling panes (`horizontal` = side by side, `vertical` = stacked).
 */
export type SplitDirection = 'horizontal' | 'vertical';

/**
 * Leaf node in the split layout tree representing a single canvas viewport pane.
 */
export interface SplitPaneLeaf {
  type: 'pane';
  id: string;
  documentId: string;
}

/**
 * Container node dividing space equally among two or more child nodes along one axis.
 */
export interface SplitGroupNode {
  type: 'split';
  id: string;
  direction: SplitDirection;
  children: SplitNode[];
}

/**
 * Recursive layout tree supporting 1:1, 1:1:1, 1:1:1:1, and 2x2 multi-pane splits.
 */
export type SplitNode = SplitPaneLeaf | SplitGroupNode;

/**
 * Active multi-pane split view configuration (2 to `MAX_SPLIT_PANES` panes).
 */
export interface SplitLayout {
  root: SplitNode;
  activePaneId: string;
}

/**
 * Anchor position used when resizing an existing pixel buffer.
 */
export type ResizeAnchor = 'top-left' | 'center';

/**
 * Temporary preview pixels rendered on top of the canvas without mutating `PixelBuffer`.
 */
export interface CanvasPreviewOverlay {
  points: readonly GridPoint[];
  color: HexColor;
  /** Opacity applied to preview pixels (`0..1`, defaults to `0.72`). */
  alpha?: number;
}

/**
 * Immutable original pixel snapshot captured before scaling or rotating a selection,
 * enabling lossless non-destructive re-sampling across repeated handle drags or angle tweaks.
 */
export interface SelectionTransformSource {
  /** Tight source bounding-box width in grid pixels. */
  width: number;
  /** Tight source bounding-box height in grid pixels. */
  height: number;
  /** Row-major pixel colors (`width * height`, `null` for transparent cells). */
  pixels: readonly PixelColor[];
  /** Row-major selection mask (`1` = inside selection, `0` = outside). */
  mask: Uint8Array;
  /** Optional lazy-cached 8x Scale2x (EPX) palette-indexed color table for fast 60fps RotSprite drags. */
  cachedRotSpritePalette?: readonly PixelColor[];
  /** Optional lazy-cached 8x Scale2x (EPX) color indices (`(width * 8) * (height * 8)`). */
  cachedRotSpriteIndices?: Int32Array;
  /** Optional lazy-cached 8x Scale2x (EPX) selection mask (`(width * 8) * (height * 8)`). */
  cachedRotSpriteMask?: Uint8Array;
}

/**
 * Non-destructive free-transform parameters attached to a lifted `PixelSelection`.
 */
export interface SelectionTransformState {
  source: SelectionTransformSource;
  /** Center X coordinate in grid-space (floating-point center of the bounding box). */
  centerX: number;
  /** Center Y coordinate in grid-space (floating-point center of the bounding box). */
  centerY: number;
  /** Horizontal scale factor (`> 0`, e.g. `1` = 100%). */
  scaleX: number;
  /** Vertical scale factor (`> 0`, e.g. `1` = 100%). */
  scaleY: number;
  /** Clockwise rotation angle in degrees (`-180..180`). */
  angleDeg: number;
  /** Active resampling algorithm (`'rotsprite'` or `'nearest'`). */
  algorithm: FreeTransformAlgorithm;
}

/**
 * Active marquee pixel selection and optional lifted floating pixels being moved.
 */
export interface PixelSelection {
  shape: SelectionShape;
  /** Integer pixel coordinates inside the selection at offset `(0, 0)`. */
  basePoints: GridPoint[];
  offsetX: number;
  offsetY: number;
  /** Lifted pixel colors aligned 1:1 with `basePoints`, or `null` before lifting. */
  floatingPixels: PixelColor[] | null;
  /** Active layer buffer with the original selection cut (or intact on Alt-duplicate). */
  baseLayerBuffer: PixelBuffer | null;
  /** Optional non-destructive Scale/RotSprite transform state anchored to the original lifted pixels. */
  transform?: SelectionTransformState | null;
}

/**
 * Lossless pixel clipboard entry captured from a selection, active layer, or pasted image.
 */
export interface PixelClipboardData {
  shape: SelectionShape;
  /** Bounding-box width in grid pixels. */
  width: number;
  /** Bounding-box height in grid pixels. */
  height: number;
  /** Original top-left X coordinate in the source canvas. */
  originX: number;
  /** Original top-left Y coordinate in the source canvas. */
  originY: number;
  /** Relative coordinates (`0..width-1`, `0..height-1`) aligned 1:1 with `pixels`. */
  points: GridPoint[];
  /** Pixel colors aligned 1:1 with `points` (`null` preserves underlying pixels on paste). */
  pixels: PixelColor[];
}

/**
 * Visual selection overlay passed to the canvas renderer (outline + optional floating pixels).
 */
export interface CanvasSelectionOverlay {
  points: readonly GridPoint[];
  floatingPixels?: readonly PixelColor[] | null;
}

/**
 * Real-time hover brush footprint and mirror-symmetry ghost preview rendered on the canvas.
 */
export interface CanvasHoverOverlay {
  /** Pixels under the primary cursor footprint (for perimeter outline). */
  primaryOutlinePoints: readonly GridPoint[];
  /** Pixels under the primary cursor that will actually be painted/shaded/erased. */
  primaryFillPoints: readonly GridPoint[];
  /** Optional per-pixel hex colors aligned 1:1 with `primaryFillPoints` (used by multi-color custom stamp brushes). */
  primaryFillColors?: readonly HexColor[] | null;
  /** Mirrored symmetry footprint pixels (for dashed ghost perimeter outline). */
  mirrorOutlinePoints: readonly GridPoint[];
  /** Mirrored symmetry pixels that will actually be painted/shaded/erased. */
  mirrorFillPoints: readonly GridPoint[];
  /** Optional per-pixel hex colors aligned 1:1 with `mirrorFillPoints`. */
  mirrorFillColors?: readonly HexColor[] | null;
  /** Active paint hex color for paint tools, or `null` for erase/shade tints. */
  fillColor: HexColor | null;
  /** Visual rendering style matching the active tool. */
  mode: 'paint' | 'erase' | 'shade-darken' | 'shade-lighten';
}

/**
 * Options controlling how the pixel grid is drawn onto an HTML5 `<canvas>`.
 */
export interface CanvasRenderOptions {
  /** Base integer pixel multiplier for each grid cell. */
  pixelScale: number;
  /** Optional zoom factor applied on top of `pixelScale` (defaults to `1`). */
  zoom?: number;
  /** Whether to draw grid lines over the canvas. */
  showGrid: boolean;
  /** Optional major tile subdivision grid interval (`0` = off, `4`, `8`, or `16` px). */
  majorGridInterval?: MajorGridInterval;
  /** Alternating checkerboard colors used to indicate transparency. */
  checkerboardColors?: readonly [HexColor, HexColor];
  /** Stroke color for optional grid overlay lines. */
  gridLineColor?: string;
  /** Optional non-destructive preview pixels overlaid during drag-based shape drawing. */
  previewOverlay?: CanvasPreviewOverlay | null;
  /** Optional marquee selection border and lifted floating pixels. */
  selectionOverlay?: CanvasSelectionOverlay | null;
  /** Optional mirror symmetry guide axis mode (`none` draws no guide lines). */
  symmetryMode?: SymmetryMode;
  /** Optional tracing reference image overlay rendered behind or above pixels. */
  referenceOverlay?: CanvasReferenceOverlay | null;
  /** Optional onion-skinning overlay displaying adjacent animation frames behind pixels. */
  onionSkinOverlay?: CanvasOnionSkinOverlay | null;
  /** Optional real-time brush footprint and mirror-symmetry ghost hover preview. */
  hoverOverlay?: CanvasHoverOverlay | null;
}

/**
 * Supported export output formats.
 */
export type ExportFormat = 'png' | 'svg' | 'webp' | 'jpeg' | 'ico';

/**
 * Options for raster image export (`png`, `webp`, `jpeg`).
 */
export interface RasterExportOptions {
  /** Integer scale multiplier applied to the exported image dimensions. */
  scale: number;
  /** Optional opaque background color, or `null` to preserve transparency (when supported). */
  backgroundColor: HexColor | null;
  /** Encoder quality (`0.1..1`) used by lossy formats (`webp`, `jpeg`). */
  quality?: number;
}

/**
 * Options for PNG raster export.
 */
export type PngExportOptions = RasterExportOptions;

/**
 * Options for multi-size favicon `.ico` export.
 */
export interface IcoExportOptions {
  /** Square pixel dimensions embedded inside the `.ico` file (e.g., `[16, 32, 48]`). */
  sizes: readonly number[];
  /** Optional opaque background color, or `null` to preserve transparency. */
  backgroundColor: HexColor | null;
}

/**
 * Options for animated multi-frame GIF89a export.
 */
export interface GifExportOptions {
  /** Integer scale multiplier applied to each frame (`1..16`). */
  scale: number;
  /** Playback frame rate in frames per second (`1..30`) used for frames without custom `frameDurationsMs`. */
  fps: number;
  /** Optional opaque background color, or `null` to preserve transparency. */
  backgroundColor: HexColor | null;
  /** Number of animation repeats (`0` = infinite loop, `1` = play once). */
  loopCount?: number;
  /** Whether to trim transparent outer margins from each frame before centering. */
  trimEachFrame?: boolean;
  /** Uniform transparent grid-pixel padding around the frame bounds (`0..8`). */
  padding?: number;
  /** Playback sequence direction (`'forward'`, `'reverse'`, or `'ping-pong'`, defaults to `'forward'`). */
  direction?: AnimationDirection;
  /** Optional per-frame duration overrides in milliseconds aligned 1:1 with `frames` (`undefined` uses `fps`). */
  frameDurationsMs?: readonly (number | undefined)[];
}

/**
 * Options for optimized SVG vector export.
 */
export interface SvgExportOptions {
  /** Integer scale multiplier applied to exported SVG pixel coordinates. */
  scale: number;
  /** Optional opaque background color, or `null` to keep transparent pixels omitted. */
  backgroundColor: HexColor | null;
}

/**
 * Unified export configuration passed from the export dialog.
 */
export interface ExportOptions {
  format: ExportFormat;
  scale: number;
  backgroundColor: HexColor | null;
  filename: string;
  quality?: number;
  icoSizes?: readonly number[];
}

/**
 * Merged rectangular run of identical color pixels used during SVG optimization.
 */
export interface SvgColorRect {
  x: number;
  y: number;
  width: number;
  height: number;
  color: HexColor;
}

/**
 * How a source image fits into the target pixel grid during import.
 */
export type ImageFitMode = 'contain' | 'cover' | 'stretch';

/**
 * Resampling filter applied when downsampling an imported image.
 */
export type ImageSamplingMode = 'smooth' | 'nearest';

/**
 * Maximum number of palette colors allowed during image import (`0` keeps original colors).
 */
export type ColorLimitOption = 0 | 8 | 16 | 32;

/**
 * Target destination when importing an external image into the workspace.
 */
export type ImportDestination = 'new-layer' | 'replace-layer' | 'new-tab';

/**
 * Configuration options for converting an external raster/SVG image into a `PixelBuffer`.
 */
export interface ImageImportOptions {
  width: number;
  height: number;
  fitMode: ImageFitMode;
  samplingMode: ImageSamplingMode;
  /** Pixels with alpha strictly below this value (`0..255`) become transparent (`null`). */
  alphaThreshold: number;
  /** Maximum unique colors via median-cut quantization (`0` disables quantization). */
  maxColors: ColorLimitOption;
}
