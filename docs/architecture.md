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
│   │   ├── ExportModal.tsx        # Modal dialog for PNG/SVG export configuration and download
│   │   ├── ImportModal.tsx        # Modal dialog for uploading and downsampling images to pixel art
│   │   ├── Modal.tsx              # Reusable accessible modal shell (Escape/backdrop dismissal)
│   │   ├── PalettePanel.tsx       # Color picker and swatch palette management UI
│   │   ├── PixelCanvas.tsx        # Single-<canvas> interactive drawing viewport wrapper
│   │   ├── SizeSelector.tsx       # Preset and custom grid dimension controls (8x8 to 100x100)
│   │   └── Toolbar.tsx            # Tool selection, shape fill mode, zoom, history & actions
│   ├── engine/
│   │   ├── canvasRenderer.ts      # Crisp HTML5 <canvas> renderer and pointer-to-grid mapping
│   │   ├── drawingTools.ts        # Bresenham line, shape rasterizers, flood fill, eyedropper
│   │   ├── exporters.ts           # PNG raster export and optimized contiguous-run SVG export
│   │   ├── history.ts             # Immutable undo/redo snapshot stack
│   │   ├── imageImporter.ts       # Image downsampling, fit placement, alpha thresholding & median-cut quantization
│   │   └── pixelBuffer.ts         # Flat pixel buffer creation, cloning, access, validation & resizing
│   ├── hooks/
│   │   └── useCanvasWheelZoom.ts  # Non-passive Ctrl/Cmd + wheel / trackpad pinch zoom hook
│   ├── App.tsx                    # Top-level UI state coordination connecting engine and components
│   ├── index.css                  # Base global styles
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
  - Creates, clones, clears, validates bounds on, reads, updates, counts opaque pixels in, parses user dimension inputs for, and resizes flat row-major `PixelBuffer` instances.
  - Enforces grid dimensions within `[8, 100]`.
- **`src/engine/drawingTools.ts`**
  - Implements Bresenham's line algorithm (`getBresenhamLinePoints`, `getLinePixels`) for gap-free pointer strokes and straight lines.
  - Implements pixel-grid shape rasterizers (`getRectanglePixels`, `getEllipsePixels`, `getShapePixels`) supporting `outline` and `filled` modes plus `Shift` aspect-ratio constraints (`constrainSquareEndPoint`, `constrainShapeEndPoint`).
  - Implements stroke/point plotting (`drawStrokeSegment`, `drawPixelPoints`), iterative flood fill (`floodFill`), color sampling (`pickPixelColor`), and unified tool dispatch (`applyDrawingTool`).
- **`src/engine/history.ts`**
  - Manages immutable undo/redo snapshots (`HistoryState`) with a configurable maximum stack depth (`DEFAULT_MAX_HISTORY_ENTRIES`).
  - Exposes pure state transitions (`createHistoryState`, `pushHistorySnapshot`, `undoHistory`, `redoHistory`, `canUndo`, `canRedo`).
- **`src/engine/canvasRenderer.ts`**
  - Renders the transparency checkerboard, pixel buffer cells, optional non-destructive drag preview overlay (`previewOverlay`), and optional grid overlay onto a single HTML5 `<canvas>` 2D context with `imageSmoothingEnabled = false`.
  - Translates DOM client pointer coordinates into integer `GridPoint` coordinates (`clientPointToGridPoint`, with optional edge clamping for shape drags).
- **`src/engine/exporters.ts`**
  - Computes optimized color rectangles (`computeOptimizedSvgRects`) by merging contiguous identical-color runs and excluding transparent pixels.
  - Serializes clean SVG markup (`exportBufferToSvgString`, accepting optional precomputed rects to avoid redundant passes) and Data URLs (`svgStringToDataUrl`), renders scaled PNG blobs via an offscreen canvas (`exportBufferToPngBlob`), and triggers browser file downloads (`triggerBlobDownload`).
- **`src/engine/imageImporter.ts`**
  - Loads external browser-supported images (`PNG`, `JPG`, `WebP`, `GIF`, `SVG`, `BMP`) and downsamples them onto an offscreen HTML5 `<canvas>` to any grid size between `8x8` and `100x100`.
  - Supports `contain`, `cover`, and `stretch` fit modes, `smooth` or `nearest` resampling, configurable alpha transparency thresholding, and optional weighted median-cut color quantization (`8`, `16`, or `32` colors).

### UI Layer (`src/components/`, `src/hooks/`, `src/App.tsx`, `src/index.css`)
React components own presentation, user input events, and view state, delegating all pixel computation to `src/engine/`.

- **`src/App.tsx`**: Orchestrates editor state (history stack, active tool, shape fill mode, active color, `localStorage`-persisted 9 favorite color slots, custom swatches, grid toggle, zoom level, hovered coordinate, import/export modal state), binds global keyboard shortcuts (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Y`, `Ctrl/Cmd+Shift+Z`, `Ctrl/Cmd+ +/-/0` canvas-only zoom, `B/E/G/I/L/R/C`, `1`-`9` & `Shift+1`-`9` favorite colors, ignoring focused inputs), and renders the dark studio layout with status bar.
- **`src/index.css`**: Defines the dark theme CSS custom properties, responsive workspace grid, toolbar/panel controls, canvas stage, and modal styling.
- **`src/hooks/useCanvasWheelZoom.ts`**: Reusable React hook intercepting `Ctrl/Cmd + Wheel` and trackpad pinch gestures on the canvas viewport for canvas-only zoom.
- **`src/components/Modal.tsx`**: Reusable accessible modal dialog shell handling `Escape`-key dismissal, backdrop clicks, header, and footer slots.
- **`src/components/Toolbar.tsx`**: Displays drawing and shape tool buttons (Pen, Eraser, Fill, Eyedropper, Line, Rect, Ellipse) with shortcut badges, Outline/Filled mode toggle, undo/redo controls, grid visibility toggle, zoom in/out/reset controls, clear action, import button, and export dialog button.
- **`src/components/SizeSelector.tsx`**: Provides quick presets (`8x8`, `16x16`, `32x32`, `64x64`, `100x100`), validated custom width/height inputs (`8`–`100`), and resize anchor selection (`Top-Left` / `Center`).
- **`src/components/PalettePanel.tsx`**: Provides 9 numbered favorite color slots (`1`-`9`) with active highlight, click-to-select, right-click/`+`/Shift+key overwrite, active color indicator, native color picker, `#RRGGBB` hex input, curated 32-color default swatches, and custom saved swatches.
- **`src/components/PixelCanvas.tsx`**: Mounts a single `<canvas>` element, manages pointer interactions via a discriminated-union `InteractionSession` state machine (`idle` / `sample` / `stroke` / `shape`) with live non-destructive shape previews, and commits completed strokes and shapes atomically to history.
- **`src/components/ImportModal.tsx`**: Provides drag-and-drop or file-picker upload for external images, target grid sizing (`8x8`–`100x100`) with aspect-ratio matching, fit/sampling/alpha/color-limit controls, and live pixel-art preview before importing into the undoable canvas buffer.
- **`src/components/ExportModal.tsx`**: Provides live previews and file downloads for PNG (`1x`, `4x`, `8x`, `16x` scale) and optimized SVG (computing merged `<rect>` descriptors once and reusing them for stats, markup preview, and Data URL preview), plus transparent/solid background selection.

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
- **CI/CD:** `.github/workflows/deploy.yml` runs on pushes to `main`, executes `npx tsc --noEmit` and `npm run build`, uploads `./dist`, and deploys via `actions/deploy-pages`.
