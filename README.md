# Pixel Image Maker

A zero-backend, browser-based pixel art and icon editor supporting customizable grid dimensions from `8x8` up to `100x100` with instant PNG and optimized SVG export.

**Live Demo:** [https://typoscript.github.io/pixel-image-maker/](https://typoscript.github.io/pixel-image-maker/)

## Features

- **Customizable Grid Sizes (`8x8` to `100x100`):** Switch instantly between `8x8`, `16x16`, `32x32`, `64x64`, and `100x100` presets or enter custom width and height dimensions with `Top-Left` or `Center` resize anchoring while preserving existing pixels.
- **High-Performance Canvas Rendering:** Renders the entire grid on a single HTML5 `<canvas>` with crisp integer scaling (`imageSmoothingEnabled = false`), transparency checkerboard background, optional grid lines, and smooth zoom controls (`25%` to `400%`).
- **Complete Drawing Toolkit:**
  - **Pen (`B`):** Continuous stroke drawing using Bresenham's line algorithm so fast mouse or touch drags leave no gaps.
  - **Eraser (`E`):** Erase pixels back to full transparency with gap-free pointer interpolation.
  - **Flood Fill (`G`):** Iterative stack-based 4-connected fill engineered to run safely up to `100x100` without call-stack overflow.
  - **Eyedropper (`I`):** Sample any color directly from the canvas into the active palette.
  - **Drag-Based Shapes (`L` Line, `R` Rectangle, `C` Ellipse):** Real-time non-destructive canvas preview during drag, `Outline` / `Filled` mode toggle, atomic single-step Undo on release, and `Shift` constraint for 45° lines, perfect squares, and circles.
- **Color Palette & Favorite Slots (`1`–`9`):** 9 persistent favorite color slots (`localStorage`) with instant `1`–`9` selection, direct inline color pickers on every slot (click the edit icon, double-click a slot, or click an already-selected slot), plus `Shift+1`–`9` / right-click save, curated 32-color pixel-art swatch grid, `#RRGGBB` hex input, and custom swatch saving.
- **Undo / Redo History:** Immutable buffer snapshot stack (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Y`, or `Ctrl/Cmd+Shift+Z`) with automatic memory capping.
- **Image Import & Pixel-Art Downsampling:** Upload or drag-and-drop any external image (`PNG`, `JPG`, `WebP`, `GIF`, `SVG`, `BMP`) and downsample it to `8x8`–`100x100` with `Contain` / `Cover` / `Stretch` fit modes, `Smooth` / `Nearest` filtering, transparency thresholding, and optional median-cut color quantization (`8`, `16`, or `32` colors) with live preview.
- **Instant PNG & Optimized SVG Export:**
  - **PNG:** Export crisp raster images at `1x`, `4x`, `8x`, or `16x` scale with transparent or solid background and live preview.
  - **SVG:** Export clean vector files that omit transparent pixels and merge adjacent identical hex colors horizontally and vertically into minimal `<rect>` elements, with live preview, markup inspection, and one-click copy/download.
- **100% Client-Side:** Runs completely in the browser with no backend required.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `B` | Select **Pen** tool |
| `E` | Select **Eraser** tool |
| `G` | Select **Flood Fill** tool |
| `I` | Select **Eyedropper** tool |
| `L` | Select **Line** tool (`Shift` snaps to 45°) |
| `R` | Select **Rectangle** tool (`Shift` locks square) |
| `C` | Select **Ellipse** tool (`Shift` locks circle) |
| `1`–`9` | Select **Favorite Color** slot `1`–`9` |
| `Shift+1`–`Shift+9` | Save active color into **Favorite Color** slot `1`–`9` |
| `Ctrl+Z` / `Cmd+Z` | **Undo** |
| `Ctrl+Y` / `Cmd+Y` / `Ctrl+Shift+Z` / `Cmd+Shift+Z` | **Redo** |
| `Ctrl++` / `Cmd++` (or `Ctrl/Cmd` + Wheel Up / Pinch Out) | **Zoom In** (canvas only) |
| `Ctrl+-` / `Cmd+-` (or `Ctrl/Cmd` + Wheel Down / Pinch In) | **Zoom Out** (canvas only) |
| `Ctrl+0` / `Cmd+0` | **Reset Zoom** to `100%` |
| `Esc` | Close active dialog |

## Tech Stack

- **Build Tool:** Vite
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

### Type Checking & Production Build

```bash
npx tsc --noEmit
npm run build
```

To preview the production build locally:

```bash
npm run preview
```

## Usage

1. Choose a preset (`8x8`, `16x16`, `32x32`, `64x64`, `100x100`) or apply custom dimensions (`8`–`100`) in the **Grid Size** panel.
2. Select a color from the **Color Palette** swatches, native color picker, or `#RRGGBB` input.
3. Draw on the **Pixel Canvas** using **Pen**, **Eraser**, **Fill**, or **Eyedropper** tools (mouse, trackpad, or touch).
4. Adjust zoom (`-`, `100%`, `+`), toggle **Grid** lines, **Undo/Redo**, **Clear**, or click **Import** to convert any existing PNG/JPG/WebP/SVG image into editable pixel art.
5. Click **Export** to preview and download your artwork as a scaled **PNG** or optimized **SVG**.

## Architecture

The codebase strictly separates React UI components (`src/components/`) from the pure TypeScript graphics engine (`src/engine/`).

See [docs/architecture.md](docs/architecture.md) for the complete directory layout, module responsibilities, and data flow.

## Deployment (GitHub Pages)

This repository is preconfigured for automated deployment to GitHub Pages at [https://typoscript.github.io/pixel-image-maker/](https://typoscript.github.io/pixel-image-maker/):

- `vite.config.ts` sets `base: '/pixel-image-maker/'`.
- `.github/workflows/deploy.yml` type-checks, builds, and deploys `./dist` whenever commits are pushed to the `main` branch.

To enable deployment on GitHub, open **Settings → Pages** in your repository and set **Source** to **GitHub Actions**.
