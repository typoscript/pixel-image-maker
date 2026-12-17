# Pixel Image Maker

A zero-backend, browser-based pixel art and icon editor supporting customizable grid dimensions from `8x8` up to `100x100` with instant PNG and optimized SVG export.

**Live Demo:** [https://typoscript.github.io/pixel-image-maker/](https://typoscript.github.io/pixel-image-maker/)

## Features

- **Customizable Grid Sizes (`8x8` to `100x100`):** Switch instantly between `8x8`, `16x16`, `32x32`, `64x64`, and `100x100` presets or enter custom width and height dimensions with `Top-Left` or `Center` resize anchoring while preserving existing pixels.
- **High-Performance Canvas Rendering, Panning, Touch Gestures, Major Grid Guides, Live Preview & 3x3 Tilemap Mode:** Renders the entire grid on a single HTML5 `<canvas>` with crisp integer scaling (`imageSmoothingEnabled = false`), transparency checkerboard background, optional 1px grid lines plus **Major Tile Grid Guides** (`4px` / `8px` / `16px` via `'` shortcut), smooth zoom controls (`25%` to `400%`), `Space + Drag` / Middle-Mouse panning, **two-finger pinch-to-zoom and two-finger panning** on touchscreens, and a collapsible sidebar **Live Preview** card (`1x` / `2x` / `4x` over Checkerboard, Dark, or Light backgrounds) featuring a **`3x3` Seamless Tile Preview** toggle and cyclic **`Wrap 50%` / `1px` edge-wrap** tools for game tiles and repeating backgrounds.
- **Complete Drawing Toolkit:**
  - **Pen (`B`) & Brush Size (`, / .`) + Square/Circle Tip + Custom Stamp Brush (`Alt+B`) + Pixel-Perfect (`P`) + Ordered Dither (`D`):** Continuous stroke drawing using Bresenham's line algorithm with adjustable `Square` or `Circle` brush tips (`1px`–`8px`), live brush/stamp hover outline (including multi-color custom stamps & mirror ghosts), capture any selection into a multi-color **Custom Stamp Brush** (`Alt+B`, `Esc` to clear), optional **Pixel-Perfect** mode (removes L-shaped corner doubles on `1px` diagonal strokes), and ordered **2x2 / 4x4 Bayer Dither** textures.
  - **Eraser (`E`):** Erase pixels back to full transparency with gap-free pointer interpolation and configurable brush size (`1px`–`8px`).
  - **Shade (`S`):** Darken (shadow) or Lighten (highlight) existing opaque pixels in smooth single-pass steps per stroke (hold `Alt` to invert direction on the fly), with classic pixel-art **Hue Shift** (warmer highlights toward yellow, cooler shadows toward indigo), brush sizes (`1px`–`8px`), Mirror Symmetry, and optional **2x2 Dither**.
  - **Flood Fill (`G`):** Iterative stack-based 4-connected fill engineered to run safely up to `100x100` without call-stack overflow.
  - **Eyedropper (`I` or Right-Click anytime):** Sample any color directly from the composited canvas into the active palette — right-click (or right-click drag) anywhere on the canvas with any tool selected to pick colors instantaneously without switching tools.
  - **Select (Rect/Ellipse/Lasso/Wand + Boolean Ops), Copy/Paste, Free Transform (Scale & RotSprite) & Move (`M`):** Select regions using `Rect`, `Ellipse` (`Shift` locks square/circle), freehand **`Lasso`**, `Wand` (click a contiguous color region or `Shift+Click` an entire connected multi-color shape; toggle Contiguous off for Global matching), or `Ctrl/Cmd+A` (full layer). Combine masks with **`New` / `+Add` / `-Sub`** modes (or `Shift+Drag` to add, `Alt+Drag` outside to subtract), **Invert Selection** (`Ctrl/Cmd+Shift+I`), or capture a selection as a **Custom Stamp Brush** (`Alt+B`). Drag the 8 bounding-box handles around any active selection for crisp **Nearest-Neighbor scaling** (`Shift` locks aspect ratio, `Alt` scales from center) or drag the top circular knob for **RotSprite arbitrary-angle rotation** (`8x` Scale2x/EPX upscaling for clean pixel-art diagonals; `Shift` snaps to `15°`, toggle between `RotSprite` and `Nearest` anytime), or press `Shift+T` to open the **Free Transform** dialog for exact scaling & angle controls on a selection or entire layer. Copy (`Ctrl/Cmd+C`), Cut (`Ctrl/Cmd+X`), and Paste (`Ctrl/Cmd+V`) pixels seamlessly across layers and canvas tabs, flip (`Shift+H` / `Shift+V`) or rotate 90° (`Shift+L` / `Shift+R`), crop canvas to selection (`Shift+K`), drag or nudge with Arrow keys (`1px`, `Shift+Arrow` `5px`), duplicate with `Alt+Drag`, clear with `Delete`, apply with `Enter`, or cancel with `Esc`.
  - **Drag-Based Shapes (`L` Line, `R` Rectangle, `C` Ellipse):** Real-time non-destructive canvas preview during drag, `Outline` / `Filled` mode toggle, atomic single-step Undo on release, and `Shift` constraint for 45° lines, perfect squares, and circles.
  - **Auto Outline (`O`):** Automatically paints a crisp 1px outer border (`4-Way` cardinal edges or `8-Way` thick sticker corners) around opaque pixels in the current selection or entire active layer using its own dedicated outline color picker (defaults to `#000000`) without changing your brush color.
  - **Mirror Symmetry (`Y`):** Toggle live `Horizontal` (left/right), `Vertical` (top/bottom), or `4-Way` quadrant mirroring across Pen, Eraser, Flood Fill, Line, Rectangle, and Ellipse with crisp dashed center guide lines.
- **Auto-Save & Project Files (`.pim.json`):** Workspaces (all tabs, layers, visibility/opacity, zoom, and split layouts) automatically save locally via IndexedDB (with `localStorage` fallback) and restore on page reload. Save (`Ctrl/Cmd+S`) or open portable `.pim.json` project files anytime to back up or share multi-layer work.
- **Color Palettes, Color Ramp & Harmony Generator, FG/BG Swap (`X`), Recent Colors, HSL Sliders, Adjustments & Color Replace:** Overlapping **Foreground & Background** color slots with instant `X` swap, Black/White reset, right-click-to-set-Background on any swatch, and an automatic persistent **Recent Colors** strip; 9 persistent favorite color slots (`localStorage`) with instant `1`–`9` selection, direct inline color pickers on every slot, `Shift+1`–`9` / right-click save, live gradient **`H / S / L` color sliders** synced bi-directionally with `#RRGGBB` hex input, a collapsible **Color Ramp & Harmony Generator** (`Ramp`: 3/5/7/9-step Hue-Shifted Shade Ramps, vivid HSL-arc / RGB FG→BG blends, and Complementary/Analogous/Triadic/Split/Tetradic harmonies with Pin/Sync and 1-click batch save to Custom Swatches), switchable classic pixel-art palette presets (**Default 32**, **PICO-8**, **Sweetie 16**, **Endesga 32**, **NES Classic**, **Game Boy**), live **Canvas Colors** extraction sorted by pixel count, persistent custom swatches, a built-in **Color Replace** utility, and a live-preview **Hue / Saturation / Lightness Adjustment** dialog (`Ctrl/Cmd+U`) scoped to the active selection or active layer.
- **Tracing Reference Image Overlay (`Trace`):** Load any external image as a non-destructive semi-transparent tracing guide rendered `Behind Pixels` or `Above Pixels` with adjustable opacity (`5%`–`90%`), fit mode (`Contain` / `Cover` / `Stretch`), and a 1-click visibility toggle in the toolbar (always excluded from exports).
- **Multi-Canvas Tabs & Drag-to-Split View (Up to 8 Unique Panes):** Work on multiple independent pixel artworks via the document tab bar (drag tabs to reorder, double-click to rename, `[` / `]` to switch). Drag any non-duplicate tab onto the top, bottom, left, or right edge of any canvas pane to preview and snap into multi-pane layouts up to 8 panes (`1:1`, `1:1:1`, `2x2`, `4x2`, or custom horizontal/vertical combinations), and drag any split pane's header bar onto another pane's edge to freely rearrange the split layout.
- **Photoshop-Style Layers, Drag Reorder, Solo & Alpha Lock:** Stack multiple layers per canvas with live mini thumbnails, drag-and-drop reordering, visibility toggles (`Alt+Click` eye icon to **Solo** a layer), per-layer **Alpha Lock** (protects transparent pixels so you can shade existing artwork cleanly), opacity slider (`0%`–`100%`), inline renaming, duplication, merge-down, **Flatten** visible layers, deletion, and automatic Porter-Duff compositing on PNG/SVG export.
- **Undo / Redo History:** Per-tab immutable `LayerStack` snapshot stack (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Y`, or `Ctrl/Cmd+Shift+Z`) covering strokes, shapes, layer edits, and resizes with automatic memory capping.
- **Image, Sprite Sheet Slicer & Animated GIF Import:** Upload or drag-and-drop any external image (`PNG`, `JPG`, `WebP`, `GIF`, `SVG`, `BMP`, `ICO`, `AVIF`) in three modes:
  - **Single Image:** Import into a **New Layer**, **Replace Layer**, or **New Tab**, downsampled to `8x8`–`100x100` with `Contain` / `Cover` / `Stretch` fit modes, `Smooth` / `Nearest` filtering, transparency thresholding, and optional median-cut color quantization (`8`, `16`, or `32` colors).
  - **Sprite Sheet Slicer:** Automatically suggests `Columns × Rows` for strips/grids, previews dashed cell boundaries directly over the source sheet, supports custom `Spacing`, `Margin`, and `Skip empty transparent cells`, and imports every frame as a sequential canvas tab.
  - **Animated GIF Frames:** Pure TypeScript GIF87a/GIF89a decoder extracts multi-frame animations (supporting LZW, interlacing, transparency, and disposal methods) directly into sequential canvas tabs with live playback preview and automatic Live Preview FPS sync.
- **Multi-Format Export (`PNG`, `SVG`, `WebP`, `JPG`, `ICO`, Sprite Sheets & Animated GIF):**
  - **Trim Transparent Borders & Padding (`0–8px`):** Automatically crop empty outer transparent margins around sprites and add crisp uniform grid-pixel padding before exporting in any format.
  - **Multi-Tab Animated GIF Export & Animation Timeline:** Preview multi-tab animations in Live Preview (`Alt+P`) with **Forward / Reverse / Ping-Pong** playback directions, clickable frame timeline chips, **per-frame duration overrides (`20–5000ms`)** persisted in `.pim.json`, Onion Skinning (`Alt+O`), and direct browser-side GIF89a export preserving exact per-frame delays, direction, transparency, and infinite/single-play looping.
  - **Multi-Tab Sprite Sheet Packing (+ JSON Metadata):** Combine all open canvas tabs into a single uniform-cell `Horizontal Strip` or configurable `Grid` sprite sheet (with optional per-frame trimming, cell spacing, and copyable/downloadable scaled JSON frame coordinates for game engines).
  - **PNG / WebP / JPG:** Export crisp scaled raster images (`1x`, `4x`, `8x`, `16x`) with transparent or solid background and adjustable compression quality (`WebP` / `JPG`).
  - **ICO (Multi-Size Favicon):** Package `16px`, `32px`, `48px`, and `64px` frames into a standards-compliant `.ico` file directly in the browser.
  - **SVG:** Export clean vector files that omit transparent pixels and merge adjacent identical hex colors horizontally and vertically into minimal `<rect>` elements, with live preview, markup inspection, and one-click copy/download.
- **Dark & Light Themes + Collapsible Sidebar (`Ctrl/Cmd+B` or `\`):** Switch between dark and light editor themes with instant `localStorage` persistence, and collapse the right inspector sidebar anytime to maximize canvas space for wide or multi-pane split editing.
- **100% Client-Side:** Runs completely in the browser with no backend required.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `B` | Select **Pen** tool |
| `E` | Select **Eraser** tool |
| `S` | Select **Shade** tool (Darken/Lighten opaque pixels, `Alt` inverts) |
| `G` | Select **Flood Fill** tool |
| `I` (or `Right-Click` on canvas) | Select **Eyedropper** tool / instantly sample color without switching tools |
| `M` | Select **Marquee / Wand Select & Move** tool (`Rect` / `Ellipse` / `Wand`) |
| `L` | Select **Line** tool (`Shift` snaps to 45°) |
| `R` | Select **Rectangle** tool (`Shift` locks square) |
| `C` | Select **Ellipse** tool (`Shift` locks circle) |
| `O` | Apply **1px Auto Outline** (`4-Way` / `8-Way`) around selection or active layer |
| `X` | Swap **Foreground & Background** colors |
| `Y` | Cycle **Mirror Symmetry** (`Off` → `Horizontal` → `Vertical` → `4-Way`) |
| `,` / `.` | Decrease / Increase **Brush Size** (`1px`–`8px`) |
| `P` | Toggle **Pixel-Perfect** `1px` Pen mode |
| `D` | Toggle **2x2 Dither** checkerboard mode (Pen / Shade) |
| `Ctrl+S` / `Cmd+S` | **Save Project** file (`.pim.json`) with all tabs, layers, and split layout |
| `Ctrl+A` / `Cmd+A` | **Select All** pixels on the active layer |
| `Ctrl+Shift+I` / `Cmd+Shift+I` | **Invert** active selection mask |
| `Alt+B` | Capture active selection as **Custom Stamp Brush** (`Esc` clears) |
| `Ctrl+C` / `Cmd+C` | **Copy** active selection (or opaque active layer) to clipboard |
| `Ctrl+X` / `Cmd+X` | **Cut** active selection (or active layer) to clipboard |
| `Ctrl+V` / `Cmd+V` | **Paste** copied pixels (or external OS clipboard image) as floating selection |
| `Shift+H` / `Shift+V` | **Flip** active selection or active layer **Horizontally / Vertically** |
| `Shift+L` / `Shift+R` | **Rotate** active selection or active layer **90° CCW / CW** |
| `Shift+T` | Open **Free Transform** dialog (**Nearest-Neighbor Scale & RotSprite Rotate**) |
| `Shift+K` | **Crop** canvas to active selection bounds |
| `Ctrl+U` / `Cmd+U` | Open **Hue / Saturation / Lightness (HSL)** batch adjustment dialog |
| `Arrow Keys` | **Nudge** active selection `1px` (`Shift+Arrow`: `5px`) |
| `Alt+Drag` | **Duplicate** and move active selection |
| `Enter` / `Delete` | **Apply** / **Delete** active selection |
| `1`–`9` | Select **Favorite Color** slot `1`–`9` |
| `Shift+1`–`Shift+9` | Save active color into **Favorite Color** slot `1`–`9` |
| `Ctrl+Z` / `Cmd+Z` | **Undo** |
| `Ctrl+Y` / `Cmd+Y` / `Ctrl+Shift+Z` / `Cmd+Shift+Z` | **Redo** |
| `Ctrl++` / `Cmd++` (or `Ctrl/Cmd` + Wheel Up / Pinch Out) | **Zoom In** (canvas only) |
| `Ctrl+-` / `Cmd+-` (or `Ctrl/Cmd` + Wheel Down / Pinch In) | **Zoom Out** (canvas only) |
| `Ctrl+0` / `Cmd+0` | **Reset Zoom** to `100%` |
| `Alt++` / `Alt+-` / `Alt+0` (or `Ctrl/Cmd+Wheel` over Preview) | **Zoom Live Preview** in / out / reset to `1x` |
| `Alt+T` | Toggle **Live Preview `3x3` Seamless Tile** mode |
| `Space + Drag` (Middle-Click or 2-Finger Drag) | **Pan** zoomed canvas viewport |
| `2-Finger Pinch` | **Zoom** canvas in / out on touchscreens |
| `'` | Cycle **Major Tile Grid Guide** (`Off` → `4px` → `8px` → `16px`) |
| `[` / `]` | Switch to **Previous / Next Canvas Tab** |
| `Alt+N` | Create **New Canvas Tab** |
| `Ctrl+B` / `Cmd+B` (or `\`) | Toggle **Right Inspector Sidebar** (collapse/expand) |
| `?` | Open **Help & Keyboard Shortcuts** dialog |
| `Esc` | Close active dialog |

## Tech Stack

- **Build Tool & Testing:** Vite + Vitest
- **UI Framework:** React + TypeScript (strict mode)
- **Graphics Engine:** Pure TypeScript + HTML5 `<canvas>` (isolated from React)
- **Hosting:** GitHub Pages via GitHub Actions

## Getting Started

### Prerequisites

- Node.js 20+ (Node.js 22 recommended)
- npm

### Installation

```bash
npm install
```

### Development Server

```bash
npm run dev
```

Open the local URL printed by Vite in your browser.

### Type Checking, Unit Tests & Production Build

```bash
npx tsc --noEmit
npm test
npm run build
```

To preview the production build locally:

```bash
npm run preview
```

## Usage

1. Use the **Document Tab Bar** above the canvas to create (`+ New`), rename (double-click), switch, or close multiple independent canvases.
2. Choose a preset (`8x8`–`100x100`) or apply custom dimensions in the right-side **Grid Size** panel, select colors in **Color Palette** (or `1`–`9` favorite slots), and manage layers in the **Layers** panel below it.
3. Draw on the active layer using **Pen**, **Eraser**, **Fill**, **Eyedropper**, **Line**, **Rect**, or **Ellipse** tools (mouse, trackpad, or touch).
4. Adjust zoom (`Ctrl/Cmd + +/-/0` or `Ctrl/Cmd + Wheel`), toggle **Grid** lines, **Undo/Redo**, **Clear** the active layer, or click **Import** to load any image as a new layer, replacement layer, or new canvas tab.
5. Click **Export** to preview and download the composited visible layers as **PNG**, **SVG**, **WebP**, **JPG**, or multi-size **ICO (Favicon)**.

## Architecture

The codebase strictly separates React UI components (`src/components/`) from the pure TypeScript graphics engine (`src/engine/`).

See [docs/architecture.md](docs/architecture.md) for the complete directory layout, module responsibilities, and data flow.

## Deployment (GitHub Pages)

This repository is preconfigured for automated deployment to GitHub Pages at [https://typoscript.github.io/pixel-image-maker/](https://typoscript.github.io/pixel-image-maker/):

- `vite.config.ts` sets `base: '/pixel-image-maker/'`.
- `.github/workflows/deploy.yml` type-checks, builds, and deploys `./dist` whenever commits are pushed to the `main` branch.

To enable deployment on GitHub, open **Settings → Pages** in your repository and set **Source** to **GitHub Actions**.
