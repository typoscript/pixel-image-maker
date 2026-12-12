# AGENTS.md

## Language & Documentation Policy (STRICT)
- **User Prompts vs. Repository Output:** User instructions may be written in Korean, but **all repository artifacts MUST be written strictly in English**.
- **English-Only Scope:** Source code identifiers, inline comments, JSDoc, `README.md`, architectural docs, UI labels/tooltips, error messages, and commit messages must all be in English. Do not leave Korean text in any committed file.

## Rule Synchronization (`AGENTS.md` & `CLAUDE.md`)
- Keep `AGENTS.md` and `CLAUDE.md` aligned on shared project rules.
- Whenever you update rules in either `AGENTS.md` or `CLAUDE.md`, update the other file as well so both stay in sync.

## Project Overview
A zero-backend, browser-based pixel art and icon editor supporting customizable grid dimensions (`8x8` up to `100x100`) with instant PNG and SVG export.

## Tech Stack
- **Build Tool:** Vite
- **UI Layer:** React + TypeScript (strict mode)
- **Core Graphics Engine:** Pure TypeScript + HTML5 `<canvas>` (zero React dependencies inside graphics/engine modules)
- **Deployment:** GitHub Pages via GitHub Actions

## Engineering Rules
1. **Strict Separation of Concerns:** Keep pixel buffer state, drawing/fill algorithms, canvas rendering, and PNG/SVG export logic isolated from React (`react`, `react-dom`) in dedicated TypeScript modules.
2. **Performance at 100x100:** Do not render individual DOM elements per pixel. Render the entire grid onto a single HTML5 `<canvas>` using crisp integer scaling (`imageSmoothingEnabled = false`).
3. **Pointer & Drawing Accuracy:** Use Bresenham's line algorithm between consecutive pointer-move events so fast mouse/touch drags never leave gaps.
4. **Clean SVG Export:** Merge contiguous runs of identical hex colors into minimal `<rect>` elements rather than emitting one `<rect>` per pixel. Exclude transparent pixels from the exported SVG.
5. **Type Safety:** Avoid `any`. Define explicit interfaces and union types for state, tools, and export options.
6. **File Hygiene:** Write files in UTF-8 without BOM. Keep configuration files clean and properly formatted.
7. **Architecture Reference:** Refer to `docs/architecture.md` when inspecting or modifying directory structure, and update it when the layout changes.
8. **Verification:** Run `npx tsc --noEmit` and `npm run build` after changes to verify there are no TypeScript or build errors.
9. **Auto Commit & Push:** After completing a task and passing verification, automatically stage, commit (with a concise English commit message), and push changes to `origin/main` unless the user explicitly asks not to.
