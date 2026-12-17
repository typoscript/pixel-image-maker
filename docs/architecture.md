# Architecture Overview

Pixel Image Maker is a zero-backend, browser-based pixel art and icon editor supporting grid sizes from `8x8` up to `100x100` with instant PNG and optimized SVG export.

## Core Architectural Principles

1. **Strict Separation of Concerns:** All pixel buffer operations, drawing algorithms, undo/redo history management, HTML5 `<canvas>` rendering, and PNG/SVG export logic reside in `src/engine/` as pure TypeScript modules with zero `react` or `react-dom` imports.
2. **High-Performance Canvas Rendering:** The entire pixel grid (up to `100x100`) is rendered onto a single HTML5 `<canvas>` using crisp integer scaling (`imageSmoothingEnabled = false`), avoiding per-pixel DOM nodes.
3. **Continuous Pointer Drawing:** Pointer drag gestures interpolate between consecutive grid coordinates using Bresenham's line algorithm so fast mouse or touch movements never leave gaps.
4. **Optimized Vector Export:** SVG export merges contiguous runs of identical hex colors into minimal `<rect>` elements and omits transparent pixels.
5. **Strict Type Safety:** Explicit interfaces and union types are shared via `src/types.ts` under TypeScript strict mode without `any`.

## Directory Structure

```text
pixel-image-maker/
├── .github/
│   └── workflows/
│       └── deploy.yml             # CI/CD workflow for GitHub Pages deployment on push to main
├── docs/
│   └── architecture.md            # Directory structure, boundaries, and module responsibilities
├── src/
│   ├── components/
│   │   ├── export/                # ExportModal sub-components (format options, sprite sheet, meta, preview)
│   │   ├── import/                # ImportModal sub-components (file dropzone & pixelated preview panel)
│   │   ├── palette/               # PalettePanel sub-components (favorites, FG/BG, HSL, ramp/harmony, swatches, replace)
│   │   ├── toolbar/               # ToolOptionsBar sub-components (contextual tool options & transforms)
│   │   ├── AdjustColorModal.tsx   # Modal for live Hue/Saturation/Lightness batch adjustment
│   │   ├── CanvasSplitStage.tsx   # Single & multi-pane (up to 8) drag-to-split canvas stage
│   │   ├── DocumentTabBar.tsx     # Horizontal multi-canvas document tabs above the canvas
│   │   ├── ExportModal.tsx        # Modal dialog for PNG/SVG/WebP/JPG/ICO & Sprite Sheet export
│   │   ├── FreeTransformModal.tsx # Modal for live Nearest-Neighbor scaling & RotSprite arbitrary-angle rotation
│   │   ├── HelpModal.tsx          # Interactive Quick Guide and Keyboard Shortcuts reference modal
│   │   ├── icons.tsx              # Reusable inline SVG icon components shared across bars & panels
│   │   ├── ImportModal.tsx        # Modal dialog for uploading and downsampling images to pixel art
│   │   ├── InlineEditableText.tsx # Reusable double-click inline rename text input component
│   │   ├── LayersPanel.tsx        # Photoshop-style Layers inspector panel below Color Palette
│   │   ├── LivePreviewPanel.tsx   # Compact 1x/2x/4x/8x & 3x3 seamless tile preview card with +/- zoom & Wrap Offset controls
│   │   ├── Modal.tsx              # Reusable accessible modal shell (Escape/backdrop dismissal)
│   │   ├── PalettePanel.tsx       # Favorite color slots (1-9), color picker, and swatch palette UI
│   │   ├── PixelCanvas.tsx        # Single-<canvas> multi-layer interactive drawing viewport
│   │   ├── ReferenceOverlayModal.tsx # Modal for loading/configuring tracing reference image guides
│   │   ├── SelectionTransformOverlay.tsx # Interactive on-canvas selection scale & RotSprite rotate handles
│   │   ├── SizeSelector.tsx       # Preset and custom grid dimension controls (8x8 to 100x100)
│   │   ├── SplitPaneView.tsx      # Individual split pane with draggable header & drop overlays
│   │   ├── StatusBar.tsx          # Bottom status bar showing size, layer, tool, cursor & hints
│   │   ├── ToolOptionsBar.tsx     # Secondary bar for drawing tools, contextual options, mirror, transform & outline
│   │   └── Toolbar.tsx            # Top header bar for history, clipboard, view/zoom, project I/O & export
│   ├── constants/
│   │   ├── editor.ts              # Default palettes, favorite defaults, zoom steps, and tool labels
│   │   ├── palettes.ts            # Curated classic pixel-art palette presets (PICO-8, Sweetie 16, Endesga 32, NES, Game Boy)
│   │   ├── toolCursors.ts         # Custom 24x24 inline SVG cursors per drawing/shape tool & fill mode
│   │   └── toolDefinitions.tsx    # Toolbar drawing tool metadata, shortcut badges & inline SVG icons
│   ├── engine/
│   │   ├── __tests__/             # Vitest unit tests for pure graphics engine modules
│   │   ├── canvasCoordinates.ts   # Integer pixel scaling & DOM/grid coordinate conversion helpers
│   │   ├── canvasHoverOverlay.ts  # Real-time brush footprint & mirror-symmetry ghost hover overlay renderer
│   │   ├── canvasOverlays.ts      # Non-destructive grid, major guides, symmetry, selection, onion skin & trace overlays
│   │   ├── canvasRenderer.ts      # Crisp HTML5 <canvas> single-buffer, tiled & multi-layer renderer facade
│   │   ├── clipboard.ts           # Pixel Copy/Cut/Paste, PNG clipboard sync & image paste decoder
│   │   ├── colorAdjust.ts         # Batch Hue / Saturation / Lightness buffer adjustment engine
│   │   ├── colorQuantizer.ts      # Weighted median-cut RGB palette quantization
│   │   ├── colorRamp.ts           # Hue-shifted pixel-art shade ramps, FG->BG blends & color harmonies
│   │   ├── colorUtils.ts          # Hex/RGB/HSL conversion, validation, and normalization helpers
│   │   ├── customBrush.ts         # Multi-color Custom Stamp Brush capture & symmetrical stroke stamping
│   │   ├── dither.ts              # Ordered 2x2 & 4x4 Bayer dither matrices and Linear/Radial pixel gradient engine
│   │   ├── drawingTools.ts        # Stroke plotting, flood fill, eyedropper & unified tool dispatch
│   │   ├── exporters.ts           # Unified raster export facade (PNG/WebP/JPG) & browser downloads
│   │   ├── exportTransforms.ts    # Transparent-border trim, uniform padding & multi-tab sprite sheet packing
│   │   ├── freeTransform.ts       # Nearest-Neighbor scaling & RotSprite (8x Scale2x EPX) arbitrary-angle rotation
│   │   ├── gifExporter.ts         # Pure TS Animated GIF89a LZW encoder with transparency & NETSCAPE2.0 looping
│   │   ├── gifImporter.ts         # Pure TS GIF87a/89a binary decoder (LZW, interlacing, disposal methods & FPS)
│   │   ├── history.ts             # Immutable undo/redo snapshot stack (buffer & layer stack)
│   │   ├── icoExporter.ts         # Multi-size favicon `.ico` binary packer & square frame renderer
│   │   ├── imageImporter.ts       # Image downsampling, fit placement & alpha thresholding
│   │   ├── layerCompositor.ts     # Bottom-to-top Porter-Duff layer alpha compositing engine
│   │   ├── layers.ts              # Multi-layer stack CRUD, ordering, resizing, merging & flattening
│   │   ├── outline.ts             # Automatic 1px 4-way / 8-way outer border generator
│   │   ├── paletteTools.ts        # Canvas palette color extraction & scoped Color Replace engine
│   │   ├── pixelBuffer.ts         # Flat pixel buffer creation, cloning, access, validation & resizing
│   │   ├── selection.ts           # Rect/Ellipse marquee selection, floating pixel lift/move & delete
│   │   ├── shading.ts             # Lighten/Darken shading brush with Hue Shift & single-pass stroke tracking
│   │   ├── shapeTools.ts          # Bresenham line, rectangle, ellipse rasterizers & Shift snap
│   │   ├── spriteSheetImporter.ts # Sprite sheet grid slicer (Cols x Rows, spacing, margin & empty-frame filter)
│   │   ├── svgExporter.ts         # Contiguous-run SVG rectangle optimizer & markup serializer
│   │   ├── symmetry.ts            # Mirror symmetry coordinate expansion (H / V / 4-Way)
│   │   └── transform.ts           # Horizontal/vertical flip, 90-degree CW/CCW rotation & cyclic wrap offset
│   ├── hooks/
│   │   ├── __tests__/             # Vitest unit tests for pure hook session helpers
│   │   ├── canvasInteractionSessions.ts # Pure pointer session types & stroke/shade/shape/selection transition helpers
│   │   ├── useCanvasInteraction.ts # Canvas pointer state machine (stroke/shade/shape/marquee/move)
│   │   ├── useCanvasPan.ts        # Space+Drag & middle-mouse scroll panning hook for viewports
│   │   ├── useCanvasSurfaceRenderer.ts # Reactive `<canvas>` layer stack, overlay & hover footprint rendering sync
│   │   ├── useCanvasTouchGestures.ts # Multi-touch two-finger pinch zoom & two-finger pan hook
│   │   ├── useCanvasWheelZoom.ts  # Non-passive Ctrl/Cmd + wheel / trackpad pinch zoom hook
│   │   ├── useCustomSwatches.ts   # Persistent user-saved custom color swatches (`localStorage`)
│   │   ├── useEditorPreferences.ts # Persistent Dark/Light theme and collapsible sidebar preferences
│   │   ├── useEditorShortcuts.ts  # Global keyboard shortcuts (single stable listener via options ref)
│   │   ├── useEditorToolState.ts  # Active tool, brush/dither/shade/symmetry/outline/overlay state
│   │   ├── useExportModalState.ts # ExportModal options, derived frames, debounced GIF preview & downloads
│   │   ├── useFavoriteColors.ts   # Persistent 9-slot favorite color state (`localStorage`)
│   │   ├── usePixelClipboard.ts   # Workspace Copy/Cut/Paste & OS clipboard image interop hook
│   │   ├── useProjectPersistence.ts # IndexedDB auto-save hydration & portable `.pim.json` file I/O
│   │   ├── useSelectionAndEditActions.ts # Selection commit/nudge/delete & Auto Outline/Transform/Replace actions
│   │   ├── useSplitView.ts        # Multi-pane split view state & workspace tab synchronization
│   │   ├── useStatusNotice.ts     # Transient status-bar info/error notices with auto-dismiss timer
│   │   ├── useTransientCopy.ts    # Clipboard copy helper with auto-resetting transient status
│   │   ├── useWorkspaceDocuments.ts # Atomic multi-canvas documents, history, zoom & layer coordination
│   │   └── useWorkspaceLayerActions.ts # Per-document layer CRUD & single-snapshot opacity slider commits
│   ├── styles/
│   │   ├── canvas.css             # Document tab bar, canvas viewport, hover outline, and status bar
│   │   ├── layers.css             # Layers inspector panel, thumbnails, drag indicators & action bar
│   │   ├── layout.css             # App shell, header, toolbar, workspace grid, and sidebar shell
│   │   ├── modals.css             # Shared modal shell, Export, Import, and Help dialog styles
│   │   ├── palette.css            # Favorite slots, FG/BG widget, HSL sliders, swatches & Color Replace
│   │   ├── panels.css             # Size Selector and Live Preview inspector panel styles
│   │   ├── responsive.css         # Mobile/tablet horizontal scroll toolbars, slide-over drawer & quick dock
│   │   └── tokens.css             # Dark & Light theme CSS variables, base resets, and shared form primitives
│   ├── utils/
│   │   ├── __tests__/             # Vitest unit tests for storage, split layout, workspace & touch gestures
│   │   ├── localStorage.ts        # SSR-safe, exception-resilient `localStorage` string & JSON helpers
│   │   ├── projectAutoSaveDb.ts   # IndexedDB browser auto-save persistence with `localStorage` fallback
│   │   ├── projectStorage.ts      # `.pim.json` project serialization, runtime validation & file download
│   │   ├── splitLayout.ts         # Pure recursive split-tree helpers (up to 8 panes: 1:1..2x2..4x2)
│   │   ├── touchGestures.ts       # Pure two-finger midpoint, distance & pinch-step hysteresis math
│   │   └── workspaceState.ts      # Pure multi-canvas workspace tab, zoom & import state reducers
│   ├── App.tsx                    # Top-level UI state coordination connecting engine and components
│   ├── index.css                  # Root stylesheet importing modular `src/styles/*` + responsive rules
│   ├── main.tsx                   # React application entry point
│   ├── types.ts                   # Shared framework-agnostic domain types and constants
│   └── vite-env.d.ts              # Vite client ambient type declarations
├── AGENTS.md                      # Repository engineering rules for AI agents
├── CLAUDE.md                      # Synchronized agent rule reference
├── index.html                     # Vite HTML entry document
├── package.json                   # Dependencies and npm scripts
├── README.md                      # Project overview, setup, and usage guide
├── tsconfig.json                  # Strict TypeScript compiler configuration
└── vite.config.ts                 # Vite bundler configuration with GitHub Pages base path
```

## Module Responsibilities

### Domain Types (`src/types.ts`)
- Defines shared framework-agnostic types (`HexColor`, `PixelColor`, `GridPoint`, `GridDimensions`, `PixelBuffer`, `DrawingTool`, `HistoryState`, `CanvasRenderOptions`, `ExportFormat`, `PngExportOptions`, `SvgExportOptions`, `ExportOptions`, `SvgColorRect`).
- Exports grid boundary constants (`MIN_GRID_SIZE = 8`, `MAX_GRID_SIZE = 100`).

### Core Graphics Engine (`src/engine/`)
All modules under `src/engine/` must remain pure TypeScript with zero React dependencies.

- **`src/engine/pixelBuffer.ts`**
  - Creates, clones, clears, validates bounds on, reads, updates, counts opaque pixels in, parses user dimension inputs for, crops (`cropPixelBuffer`), and resizes flat row-major `PixelBuffer` instances.
  - Enforces grid dimensions within `[8, 100]`.
- **`src/engine/colorUtils.ts`**
  - Validates and normalizes hex color strings (`isValidHexColor`, `normalizeHexColor`), maintains MRU recent color lists (`pushRecentColor`, `MAX_RECENT_COLORS`), and converts cleanly between RGB, HSL, and `#rrggbb` (`rgbToHex`, `parseHexRgb`, `rgbToHsl`, `hslToRgb`, `hexToHsl`, `hslToHex`).
- **`src/engine/colorAdjust.ts`**
  - Performs relative Hue (`-180°..+180°`), Saturation (`-100%..+100%`), and Lightness (`-100%..+100%`) adjustments across single hex colors (`adjustHexColorHsl`) and full or selection-scoped `PixelBuffer`s (`adjustBufferHsl`) while preserving transparency.
- **`src/engine/colorQuantizer.ts`**
  - Implements weighted median-cut color quantization (`buildMedianCutPalette`, `findNearestPaletteColor`, `buildQuantizedHexLookup`) for reducing RGB sets to compact pixel-art palettes.
- **`src/engine/colorRamp.ts`**
  - Generates hue-shifted shadow-to-highlight shade ramps (`generateShadeRamp`, `3/5/7/9` steps, warming highlights toward yellow and cooling shadows toward indigo while keeping neutral grays untinted), FG-to-BG blend ramps (`generateBlendRamp` in shortest-arc HSL or linear RGB), and classic color-wheel harmonies (`generateColorHarmony`: Complementary, Analogous, Triadic, Split-Complementary, Tetradic).
- **`src/engine/shapeTools.ts`**
  - Implements Bresenham's line algorithm (`getBresenhamLinePoints`, `getLinePixels`) and pixel-grid shape rasterizers (`getRectanglePixels`, `getEllipsePixels`, `getShapePixels`) supporting `outline` and `filled` modes plus `Shift` aspect-ratio constraints (`constrainSquareEndPoint`, `constrainShapeEndPoint`).
- **`src/engine/symmetry.ts`**
  - Expands single points and pixel arrays across horizontal, vertical, or 4-way quadrant mirror axes (`getSymmetricPoints`, `expandPointsWithSymmetry`, `getNextSymmetryMode`) for mirrored strokes, flood fills, and shape previews/commits.
- **`src/engine/transform.ts`**
  - Performs drift-free horizontal/vertical flips and 90-degree clockwise/counter-clockwise rotations on both full `PixelBuffer` layers (`transformPixelBuffer`) and active `PixelSelection` masks (`transformSelection`, lifting static selections into editable floating pixels), plus cyclic tile wrap-around offset shifts (`wrapOffsetPixelBuffer`).
- **`src/engine/freeTransform.ts`**
  - Implements crisp Nearest-Neighbor pixel-art scaling, Xenowhirl-style **RotSprite** arbitrary-angle rotation (3-pass `8x` Scale2x / EPX upscaling with lazy caching for 60fps interactive drags), direct Nearest-Neighbor arbitrary-angle rotation, lossless orthogonal fast paths at `0° / 90° / 180° / 270°`, non-destructive `PixelSelection` transform state (`applyFreeTransformToSelection`), whole-layer transforms (`applyFreeTransformToBuffer`), and interactive handle scaling/rotation geometry (`computeHandleScale`, `computeHandleRotationAngle`).
- **`src/engine/outline.ts`**
  - Generates a 1px outer border (`applyAutoOutline`) around opaque pixels in either `4-way` (cardinal neighbors) or `8-way` (including diagonals) mode across the whole layer or scoped to an active selection mask without overwriting existing opaque pixels.
- **`src/engine/paletteTools.ts`**
  - Extracts unique opaque colors sorted by frequency from a `PixelBuffer` (`extractPaletteFromBuffer`) and performs atomic exact-color replacement across the active layer or scoped to a selection mask (`replaceColorInBuffer`).
- **`src/engine/selection.ts`**
  - Reuses `getRectanglePixels`, `getEllipsePixels`, and `getBresenhamLinePoints` from `shapeTools.ts` for marquee & freehand **Lasso** polygon masks (`createSelectionFromBounds`, `getLassoMaskPoints`, `createLassoSelection`, `createFullCanvasSelection`), provides **Boolean selection ops** (`combineSelectionPoints`, `combineSelections` for `replace` / `add` / `subtract`, and `invertSelection`), and provides Magic Wand selection (`createWandSelection`, supporting 4-connected Contiguous or Global layer-wide matching, plus `Shift+Click` opaque-shape selection).
  - Handles lifting pixels off the active layer (cut or `Alt+Drag` duplicate), computing clipped selection bounding boxes (`getSelectionBounds`), translating selections (`translateSelection`), committing floating pixels while preserving underlying pixels through transparent holes (`commitSelectionToBuffer`), and deleting selected regions (`deleteSelectionFromBuffer`).
- **`src/engine/customBrush.ts`**
  - Extracts opaque pixels from any active selection into a centered multi-color `CustomStampBrush` (`createCustomBrushFromSelection`) and stamps it along Bresenham strokes (`drawCustomBrushStroke`) with Mirror Symmetry, Alpha Lock, and ordered Bayer dithering support.
- **`src/engine/clipboard.ts`**
  - Extracts lossless `PixelClipboardData` from active selections (including floating pixels) or full active layers (`copySelectionToClipboard`, `cutSelectionToClipboard`), creates floating `PixelSelection` pastes preserving original coordinates or centering across different canvas sizes (`createPastedSelection`), exports `1x` transparent PNG blobs for system clipboard sync (`exportClipboardToPngBlob`), and decodes pasted external image files (`decodeImageFileToClipboardData`).
- **`src/engine/dither.ts`**
  - Implements classic `2x2` and `4x4` ordered Bayer dither threshold matrices (`getBayerMatrixValue`, `getBayerThreshold`, `isDitherCell`, `getNextDitherPattern`) for Pen/Shade brush textures (`2x2`, `4x4 25%`, `4x4 50%`, `4x4 75%`) and renders crisp Linear/Radial Pixel Dither Gradients (`applyDitherGradient`, supporting `4x4 Bayer`, `2x2 Bayer`, `Smooth` RGB, `FG -> BG`, `FG -> Clear`, 45-degree Shift snapping, and `alphaLock`).
- **`src/engine/drawingTools.ts`**
  - Implements stroke/point plotting (`drawStrokeSegment`, `drawPixelPoints`) with configurable `Square` or `Circle` brush tips (`1..8px`, `clampBrushSize`, `getBrushFootprint`, `expandPointsWithBrush`), Pixel-Perfect corner-double filtering (`filterPixelPerfectPoints`), ordered `2x2`/`4x4` Bayer dithering (re-exported from `dither.ts`), layer `alphaLock` enforcement, iterative 4-connected or Global non-contiguous flood fill (`floodFill`), color sampling (`pickPixelColor`), and unified tool dispatch (`applyDrawingTool`), while re-exporting shape helpers from `shapeTools.ts`.
- **`src/engine/shading.ts`**
  - Performs single-pass-per-stroke pixel darkening and lightening (`shadeHexColor`, `shadeStrokeSegment`) with optional pixel-art Hue Shifting (warmer highlights toward yellow, cooler shadows toward indigo), supporting brush sizes (`1..8px`), mirror symmetry, and 2x2 dithering while preserving transparent pixels.
- **`src/engine/layerCompositor.ts`**
  - Composites visible layers bottom-to-top using W3C separable sRGB blend modes (`normal`, `multiply`, `screen`, `overlay`, `add`) and Porter-Duff `source-over` alpha blending (`blendChannelValue`, `compositeLayerListWithAlpha`, `compositeLayerList`, `compositeLayers`) for live canvas rendering, PNG/SVG/GIF export, live preview, and composite eyedropper sampling.
- **`src/engine/layers.ts`**
  - Manages ordered bottom-to-top `LayerStack` operations (`addLayer`, `duplicateLayer`, `deleteLayer`, `renameLayer`, `setLayerVisibility`, `soloLayerVisibility`, `setLayerAlphaLock`, `setLayerOpacity`, `setLayerBlendMode`, `moveLayer`, `reorderLayer`, `mergeLayerDown`, `flattenVisibleLayers`, `resizeLayerStack`, `cropLayerStack`, `clearActiveLayer`, `updateActiveLayerBuffer`) and re-exports compositors from `layerCompositor.ts`.
- **`src/engine/history.ts`**
  - Manages immutable undo/redo snapshots for both `PixelBuffer` and multi-layer `LayerStack` states (`HistoryStack<T>`) with a configurable maximum stack depth (`DEFAULT_MAX_HISTORY_ENTRIES`).
- **`src/engine/canvasCoordinates.ts`**: Computes crisp integer pixel scale and backing-store canvas dimensions (`getEffectivePixelScale`, `getCanvasDimensions`) and converts between DOM client coordinates and integer grid cells (`clientPointToGridPoint`, `clientPointToUnclampedGridPoint`, `gridPointToCanvasRect`).
- **`src/engine/canvasHoverOverlay.ts`**: Computes and renders real-time brush footprint and mirror-symmetry ghost hover previews (`buildHoverFootprintOverlay`, `drawHoverOverlay`) respecting brush size, 2x2 Dither lattice, Alpha Lock, and Mirror Symmetry.
- **`src/engine/canvasOverlays.ts`**: Renders non-destructive overlays onto a 2D canvas context: shape previews, lifted floating selection pixels, dual-stroke dashed marquee outlines, 1px pixel grids, major tile subdivision guide lines (`4px` / `8px` / `16px`, `getMajorGridLinePositions`, `getNextMajorGridInterval`), mirror symmetry axis guides, red/blue-tinted adjacent-frame Onion Skinning overlays (`drawOnionSkinOverlay`, `blendHexWithTint`), and tracing reference images (while re-exporting `canvasHoverOverlay.ts`).
- **`src/engine/canvasRenderer.ts`**: Core surface renderer drawing the transparency checkerboard, run-length-batched pixel buffers, `3x3` seamless tiled previews (`renderTiledPixelBufferToCanvas`), and multi-layer stacks (`renderLayerStackToCanvas`) with `imageSmoothingEnabled = false`, while re-exporting public helpers from `canvasCoordinates.ts`, `canvasHoverOverlay.ts`, and `canvasOverlays.ts`.
- **`src/engine/svgExporter.ts`**
  - Computes optimized color rectangles (`computeOptimizedSvgRects`) by merging contiguous identical-color runs and excluding transparent pixels, and serializes clean SVG markup, Blobs, and Data URLs.
- **`src/engine/icoExporter.ts`**
  - Renders crisp aspect-preserving square icon frames and packs standards-compliant multi-size `.ico` favicon binaries (`packPngBuffersToIcoBytes`, `exportBufferToIcoBlob`, `exportBufferToIcoPreviewDataUrl`).
- **`src/engine/gifExporter.ts`**
  - Pure TypeScript Animated GIF89a binary encoder (`encodeFramesToGifBytes`, `exportFramesToGifBlob`, `exportFramesToGifDataUrl`, `normalizeAnimationFrames`, `buildPlaybackSequenceIndices`, `getEffectiveFrameDurationMs`) supporting transparent backgrounds, disposal method 2, NETSCAPE2.0 infinite/single-play looping, `Forward` / `Reverse` / `Ping-Pong` playback sequences, per-frame duration overrides (`20..5000ms`), variable-width LZW compression, and automatic median-cut quantization when frames exceed 255 opaque colors.
- **`src/engine/exporters.ts`**
  - Unified export facade rendering scaled PNG / WebP / JPEG blobs and Data URLs, triggering browser downloads (`triggerBlobDownload`, `downloadPixelBuffer`), and re-exporting `svgExporter.ts`, `icoExporter.ts`, and `gifExporter.ts`.
- **`src/engine/exportTransforms.ts`**
  - Computes tight opaque bounding boxes (`getOpaqueBounds`), crops transparent outer margins and applies uniform grid-pixel padding (`trimAndPadPixelBuffer`), packs multiple open tabs into uniform-cell strip or grid sprite sheets (`packSpriteSheet`), and serializes scaled JSON frame metadata (`formatSpriteSheetMetadataJson`).
- **`src/engine/imageImporter.ts`**
  - Loads external browser-supported images (`PNG`, `JPG`, `WebP`, `GIF`, `SVG`, `BMP`, `ICO`, `AVIF`) and downsamples them onto an offscreen HTML5 `<canvas>` to any grid size between `8x8` and `100x100`.
  - Supports `contain`, `cover`, and `stretch` fit modes, `smooth` or `nearest` resampling, configurable alpha transparency thresholding, and delegates color reduction to `colorQuantizer.ts`.
- **`src/engine/gifImporter.ts`**
  - Pure TypeScript GIF87a/GIF89a binary decoder (`isGifBytes`, `decodeGifLzw`, `decodeGifBytes`, `convertDecodedGifFrameToPixelBuffer`, `tryDecodeGifFile`) supporting Global/Local Color Tables, variable-width LZW decompression, 4-pass interlacing, transparent indices, GIF disposal methods (`0..3`), and automatic FPS estimation (capped safely at 64 frames).
- **`src/engine/spriteSheetImporter.ts`**
  - Slices sprite sheet images into uniform cells (`suggestSpriteSheetGrid`, `computeSpriteSheetSlices`, `sliceImageToPixelBuffers`, `renderSpriteSheetGridPreviewDataUrl`) supporting `Columns × Rows`, cell spacing, outer margin, optional empty-frame skipping, and visual grid overlay previews.

### UI Layer (`src/components/`, `src/hooks/`, `src/constants/`, `src/App.tsx`, `src/index.css`)
React components own presentation, user input events, and view state, delegating all pixel computation to `src/engine/`.

- **`src/App.tsx`**: Top-level layout and state coordinator connecting `src/engine/`, `src/hooks/`, and `src/components/`.
- **`src/constants/editor.ts`**: Stores default palettes, favorite defaults, zoom steps, tool labels, and base pixel-scale calculation.
- **`src/constants/toolCursors.ts`**: Generates high-contrast 24x24 inline SVG cursors with accurate hotspots for each drawing and shape tool (including outline vs. filled badges for Rectangle and Ellipse).
- **`src/index.css` & `src/styles/*`**: Organizes dark/light theme design tokens (`tokens.css`), shell/toolbar/grid layout (`layout.css`), Size Selector & Live Preview panels (`panels.css`), Color Palette/Favorites/HSL/Replace (`palette.css`), Layers inspector (`layers.css`), tab bar & canvas stage (`canvas.css`), modal dialogs (`modals.css`), and mobile/tablet responsive drawer, horizontal scroll rails, and quick dock styles (`responsive.css`).
- **`src/hooks/canvasInteractionSessions.ts`**: Pure TypeScript pointer-session union types and stroke/shade/shape/marquee/move-selection/wand transition helpers shared by `useCanvasInteraction.ts`.
- **`src/hooks/useCanvasInteraction.ts`**: Owns the discriminated-union `InteractionSession` pointer state machine (`idle` / `sample` / `stroke` / `shade` / `shape` / `marquee` / `move-selection`), `Shift+Click` straight-line continuation from the last stroke anchor (Pen/Eraser/Shade), instant Right-Click eyedropper sampling from any tool, and Shift-key aspect-snap listeners, delegating surface rendering to `useCanvasSurfaceRenderer`.
- **`src/hooks/useCanvasPan.ts`**: Enables smooth scroll-based canvas panning via `Space + Left-Drag` or Middle-Mouse-Button Drag across single and split-view viewports.
- **`src/hooks/useCanvasSurfaceRenderer.ts`**: Synchronizes non-destructive `<canvas>` rendering with the active `LayerStack`, shape/marquee previews, floating selections, and live brush/mirror hover footprint overlays.
- **`src/hooks/useCanvasTouchGestures.ts`**: Tracks multi-touch pointers in the capture phase for two-finger pinch-to-zoom and two-finger panning on tablets/mobile, cancelling accidental first-finger strokes automatically when a second finger lands.
- **`src/hooks/useCanvasWheelZoom.ts`**: Reusable React hook intercepting `Ctrl/Cmd + Wheel` and trackpad pinch gestures on the canvas viewport for canvas-only zoom.
- **`src/hooks/useCustomSwatches.ts`**: Persists user-saved custom palette swatches to `localStorage` with hex validation and deduplication.
- **`src/hooks/useEditorPreferences.ts`**: Persists Dark/Light editor theme (`data-theme` on `<html>`) and right inspector sidebar collapsed state in `localStorage`.
- **`src/hooks/useEditorShortcuts.ts`**: Registers a single stable global `keydown` listener (dispatching against a latest-options ref) for all editor shortcuts (`Ctrl/Cmd+Z/Y/Shift+Z/A/C/X/S/U/B`, `Ctrl/Cmd+ +/-/0`, `Alt+ +/-/0/T/N`, `B/E/S/G/I/M/L/R/C`, `,/.`, `P`, `D`, `Shift+H/V/L/R`, `O`, `X`, `Y`, `'`, `\`, `1`-`9` & `Shift+1`-`9`, `[`/`]`, `?`) while skipping events when dialogs are open or form fields are focused.
- **`src/hooks/useEditorToolState.ts`**: Centralizes active drawing tool, Foreground/Background color slots (`X` swap, Black/White reset), persistent Recent Colors MRU list, brush size, Pixel-Perfect, 2x2 Dither, Shading options, shape/selection modes, Mirror Symmetry, Auto Outline color/mode, grid visibility, and tracing reference overlay state.
- **`src/hooks/useExportModalState.ts`**: Manages `ExportModal` configuration state, derived multi-tab sprite sheet / animation frames, format-specific previews (with debounced Animated GIF preview encoding), clipboard copy feedback, and file downloads.
- **`src/hooks/useFavoriteColors.ts`**: Manages the 9 favorite color slots with `localStorage` persistence and transient save feedback.
- **`src/hooks/usePixelClipboard.ts`**: Manages workspace-wide lossless Copy, Cut, and Paste across layers and canvas tabs, syncs copied pixel regions to the system clipboard as `1x` PNGs, and handles native `paste` events (`Ctrl/Cmd+V`) for both in-app pixel data and external clipboard images.
- **`src/hooks/useProjectPersistence.ts`**: Encapsulates IndexedDB/localStorage auto-save hydration, debounced persistence, and portable `.pim.json` file open/save (flushing active floating selections synchronously before serialization).
- **`src/hooks/useSelectionAndEditActions.ts`**: Encapsulates selection commit/nudge/delete/select-all lifecycle, synchronous pre-save flush, and scoped pixel edit actions (Auto Outline, Flip/Rotate Transform, Color Replace).
- **`src/hooks/useSplitView.ts`**: Encapsulates multi-pane Split View state (up to 8 unique panes), duplicate-tab prevention, pane drag rearrangement, and active-pane synchronization across tab selection, creation, import, and closing.
- **`src/hooks/useStatusNotice.ts`**: Manages transient status-bar info/error notices with automatic timeout dismissal and unmount cleanup, keeping notice ownership decoupled from project persistence.
- **`src/hooks/useTransientCopy.ts`**: Encapsulates clipboard text copying with auto-resetting `'idle' | 'copied' | 'failed'` UI feedback and timer cleanup.
- **`src/hooks/useWorkspaceDocuments.ts`**: Manages multi-canvas documents, atomic tab switching/closing, undo/redo history, and zoom levels by delegating pure state transitions to `src/utils/workspaceState.ts` and layer actions to `useWorkspaceLayerActions`.
- **`src/hooks/useWorkspaceLayerActions.ts`**: Encapsulates per-document layer CRUD actions and single-snapshot opacity slider preview/commit behavior for `useWorkspaceDocuments`.
- **`src/components/icons.tsx`**: Centralizes reusable inline SVG icons shared across `Toolbar`, `ToolOptionsBar`, `PalettePanel`, and `ImportModal`.
- **`src/components/InlineEditableText.tsx`**: Reusable double-click inline renaming component shared by `DocumentTabBar.tsx` and `LayersPanel.tsx`.
- **`src/components/Modal.tsx`**: Reusable accessible modal dialog shell handling `Escape`-key dismissal, backdrop clicks, header, and footer slots.
- **`src/components/Toolbar.tsx`**: Primary workspace header bar containing history (`Undo`/`Redo`), clipboard (`Cut`/`Copy`/`Paste`), viewport controls (`Grid`/zoom), project file `Open`/`Save`, `Clear`, `Import`, `Export`, and Help (`?`).
- **`src/components/ToolOptionsBar.tsx`** (`src/components/toolbar/`): Secondary pixel-editing bar below the header coordinating drawing/shape tools with `ContextualToolOptions` (Brush Size `1..8px`, `Pixel-Perfect`, `2x2 Dither`, `Darken`/`Lighten` + `Hue Shift`, `Rect`/`Ellipse`/`Wand` selection masks, `Outline`/`Filled` shape modes) and `CanvasTransformControls` (Mirror Symmetry, Flip/Rotate transforms, HSL color adjustment, Auto Outline).
- **`src/components/SizeSelector.tsx`**: Provides quick presets (`8x8`, `16x16`, `32x32`, `64x64`, `100x100`), validated custom width/height inputs (`8`–`100`), and resize anchor selection (`Top-Left` / `Center`).
- **`src/components/PalettePanel.tsx`** (`src/components/palette/`): Coordinates `FavoriteColorsSection` (9 slots `1`-`9`), `DualColorSection` (FG/BG overlapping slots, `X` swap, Black/White reset, `#RRGGBB` input), `HslSlidersSection`, `ColorRampSection` (collapsible Hue-Shifted Shade Ramps, FG→BG blends, and Color Harmonies with Pin/Sync and batch save to custom swatches), reusable `SwatchGrid` instances (Recent, Curated Presets / Live Canvas Colors, Custom Swatches), and `ColorReplaceSection`.
- **`src/components/AdjustColorModal.tsx`**: Live-preview Hue / Saturation / Lightness batch adjustment dialog (`Ctrl/Cmd+U` or `HSL` button) scoped to the active selection or active layer.
- **`src/components/FreeTransformModal.tsx`**: Live-preview pixel-art scaling (`25%`–`400%` with Lock Aspect) and arbitrary-angle rotation (`-180°` to `+180°`, **RotSprite** 8x EPX vs. **Nearest-Neighbor**) dialog (`Shift+T` or `Transform` button) scoped to the active selection or active layer.
- **`src/components/SelectionTransformOverlay.tsx`**: Interactive on-canvas selection bounding-box overlay with 8 scale handles (`Shift` aspect lock, `Alt` scale from center), a top rotation knob (`Shift` 15° snap), and a live dimension/angle HUD badge.
- **`src/components/ReferenceOverlayModal.tsx`**: Modal for loading and configuring non-destructive tracing reference image overlays (`Behind Pixels` or `Above Pixels`, opacity, fit mode, and visibility toggle — always excluded from exports).
- **`src/components/PixelCanvas.tsx`**: Mounts a single `<canvas>` element, displays custom tool cursors and hover pixel indicator, and delegates pointer interactions to `useCanvasInteraction`.
- **`src/components/CanvasSplitStage.tsx`**: Coordinates single view and recursive multi-pane drag-to-split layout trees up to 8 unique panes with compact styling at 5+ panes.
- **`src/components/SplitPaneView.tsx`**: Renders an individual split pane with a draggable header bar for rearranging panes, duplicate-protected document selector, close button, and per-pane drop preview overlays.
- **`src/components/StatusBar.tsx`**: Renders the bottom editor status bar showing active canvas size, layer name, active tool/mode, cursor coordinates, hovered pixel hex color, and contextual shortcut hints.
- **`src/utils/localStorage.ts`**: Framework-agnostic, SSR-safe, exception-resilient string and validated JSON `localStorage` helpers shared across preference/palette hooks and components.
- **`src/utils/projectAutoSaveDb.ts`**: Framework-agnostic browser auto-save persistence backed by IndexedDB with a safe `localStorage` fallback (`saveAutoSaveProject`, `loadAutoSaveProject`).
- **`src/utils/projectStorage.ts`**: Framework-agnostic `.pim.json` workspace serializer, strict runtime JSON validator/sanitizer, and file download helper (`serializeWorkspaceToProject`, `parseProjectData`, `parseProjectJson`, `downloadProjectFile`).
- **`src/utils/splitLayout.ts`**: Framework-agnostic pure tree utilities managing recursive multi-pane split layouts (same-axis flattening for equal splits, cross-axis nesting for `2x2` / `4x2` grids, duplicate-document prevention, drag-to-rearrange `movePaneInLayout`, max-8-pane cap, normalization on pane/tab close, and adjacent pane cycling).
- **`src/components/DocumentTabBar.tsx`**: Renders open canvas tabs directly above the canvas stage with independent dimensions, inline double-click renaming, drag-and-drop tab reordering, drag-to-split support, per-tab duplicate controls (`Alt+D` for active tab), close controls, and `+ New` canvas creation.
- **`src/components/LayersPanel.tsx`**: Renders Photoshop-style layers top-to-bottom below the Color Palette with live mini-canvas thumbnails, drag-and-drop reordering, visibility toggles, `Alt+Click` Solo visibility, per-layer Alpha Lock toggles, Blend Mode selector & badges (`Normal` / `Multiply` / `Screen` / `Overlay` / `Add`), inline renaming, opacity slider, duplicate, merge-down, flatten-visible, and delete controls.
- **`src/components/LivePreviewPanel.tsx`**: Renders a collapsible real-time preview of the composited canvas inside a fixed-height stage at crisp integer scales (`1x`, `2x`, `4x`, `8x`) with dedicated non-overlapping `+/-` zoom buttons over Checkerboard, Dark, or Light backgrounds, multi-tab frame animation playback (`Play`/`Pause`, `Forward`/`Reverse`/`Ping-Pong` direction cycling, `1–30 FPS`, clickable frame timeline chips, per-frame `ms` duration overrides, `Alt+P`), a `3x3` seamless tilemap toggle, and cyclic `Wrap 50%` / `1px` edge-wrap controls in the right inspector sidebar.
- **`src/components/ImportModal.tsx`** (`src/components/import/`): Coordinates drag-and-drop/file-picker upload (`ImportDropzone`), configuration controls (`ImportControlsPanel`: `Single Image`, `Sprite Sheet` slicer with `Cols × Rows`/spacing/margin/skip-empty, and `GIF Frames` multi-frame mode with target grid sizing `8x8`–`100x100`, fit/sampling/alpha/color-limit), and live pixel-art, slice-grid overlay, and animated frame scrubber previews (`ImportPreviewPanel`).
- **`src/components/HelpModal.tsx`**: Displays an interactive Quick Guide and categorized Keyboard Shortcuts reference modal (`?` button in the toolbar or `?` shortcut).
- **`src/components/ExportModal.tsx`** (`src/components/export/`): Coordinates PNG, WebP, JPG, multi-size ICO, optimized SVG, multi-tab Sprite Sheet packing, and multi-tab Animated GIF exports with transparent-border trimming and uniform padding (`0–8px`) via `SpriteSheetOptionsSection`, `AnimatedGifOptionsSection`, `ExportFormatOptions`, `ExportMetaBox`, `ExportPreviewPanel`, and `exportModalUtils`.

## Data Flow

```text
User Pointer / UI Action
        │
        ▼
React Component (src/components/*)
        │  invokes callback
        ▼
App Coordinator (src/App.tsx)
        │  calls pure functions
        ▼
Core Engine (src/engine/*)
  ├── drawingTools.ts / pixelBuffer.ts  ──▶  produces next PixelBuffer
  ├── history.ts                        ──▶  updates undo/redo snapshots
  ├── canvasRenderer.ts                 ──▶  draws crisp grid onto <canvas>
  └── exporters.ts                      ──▶  generates PNG Blob or SVG string
```

## Build & Deployment

- **Bundler:** Vite (`vite.config.ts`) configured with `base: '/pixel-image-maker/'` so asset paths resolve correctly on GitHub Pages.
- **CI/CD:** `.github/workflows/deploy.yml` runs on pushes to `main`, executes `npx tsc --noEmit` and `npm run build`, uploads `./dist`, and deploys via `actions/deploy-pages`. Unit tests run via `npm test` (`vitest run`).
