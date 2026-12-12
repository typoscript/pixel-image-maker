# CLAUDE.md

Follow all rules, architecture boundaries, and conventions defined in `AGENTS.md` and `CLAUDE.md`.

## Rule Synchronization (`AGENTS.md` & `CLAUDE.md`)
- Keep `CLAUDE.md` and `AGENTS.md` synchronized on shared project rules.
- Whenever you update rules in either `CLAUDE.md` or `AGENTS.md`, update the other file as well so both stay in sync.

## Language & Documentation Policy (STRICT)
- **User Prompts vs. Repository Output:** User instructions may be written in Korean, but **all repository artifacts MUST be written strictly in English**.
- **English-Only Scope:** Source code identifiers, inline comments, JSDoc, `README.md`, architectural docs, UI labels/tooltips, error messages, and commit messages must all be in English. Do not leave Korean text in any committed file.

## Key Engineering Rules
1. **Engine Isolation:** Keep pixel buffer state, drawing/fill algorithms, canvas rendering, and PNG/SVG export logic in pure TypeScript with zero React (`react`, `react-dom`) dependencies.
2. **Performance at 100x100:** Render on a single HTML5 `<canvas>` with `imageSmoothingEnabled = false` rather than creating per-pixel DOM nodes.
3. **Drawing & Export:** Use Bresenham's line algorithm for pointer drags, and merge contiguous identical colors into `<rect>` elements while skipping transparent pixels on SVG export.
4. **Architecture Reference:** Check and update `docs/architecture.md` whenever the project directory layout changes.
5. **Verification:** Run `npx tsc --noEmit` and `npm run build` after changes to verify zero TypeScript or bundling errors.
6. **Auto Commit & Push:** After completing a task and passing verification, automatically stage, commit (with a concise English commit message), and push changes to `origin/main` unless the user explicitly asks not to.
