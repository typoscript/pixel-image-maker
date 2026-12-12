# Pixel Image Maker

A zero-backend, browser-based pixel art and icon editor supporting customizable grid dimensions from `8x8` up to `100x100` with instant PNG and optimized SVG export.

**Live Demo:** [https://typoscript.github.io/pixel-image-maker/](https://typoscript.github.io/pixel-image-maker/)

## Features

- **Customizable Grid Sizes:** Create icons and pixel art at any resolution from `8x8` up to `100x100`.
- **High-Performance Canvas Rendering:** Renders the entire grid on a single HTML5 `<canvas>` with crisp integer scaling (`imageSmoothingEnabled = false`) instead of per-pixel DOM elements.
- **Smooth Drawing Tools:** Designed for pencil, eraser, flood fill, and eyedropper workflows using Bresenham's line algorithm so fast mouse or touch drags leave no gaps.
- **Undo / Redo History:** Immutable buffer snapshot stack for safe experimentation.
- **Clean PNG & SVG Export:**
  - Export scaled raster PNG images with optional transparency.
  - Export minimal SVG files that merge contiguous runs of identical colors into compact `<rect>` elements while omitting transparent pixels.
- **100% Client-Side:** Runs completely in the browser with no backend required.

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

1. Choose your canvas dimensions (`8x8` through `100x100`) in the **Size Selector**.
2. Pick a color from the **Palette Panel** and choose a drawing tool from the **Toolbar** (pencil, eraser, flood fill, or eyedropper).
3. Draw directly on the **Pixel Canvas** using mouse or touch input.
4. Use undo/redo or toggle the grid overlay as needed.
5. Open the **Export** dialog to download your artwork as a crisp PNG or optimized SVG.

## Architecture

The codebase strictly separates React UI components (`src/components/`) from the pure TypeScript graphics engine (`src/engine/`).

See [docs/architecture.md](docs/architecture.md) for the complete directory layout, module responsibilities, and data flow.

## Deployment (GitHub Pages)

This repository is preconfigured for automated deployment to GitHub Pages at [https://typoscript.github.io/pixel-image-maker/](https://typoscript.github.io/pixel-image-maker/):

- `vite.config.ts` sets `base: '/pixel-image-maker/'`.
- `.github/workflows/deploy.yml` type-checks, builds, and deploys `./dist` whenever commits are pushed to the `main` branch.

To enable deployment on GitHub, open **Settings → Pages** in your repository and set **Source** to **GitHub Actions**.
