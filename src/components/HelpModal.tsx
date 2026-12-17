import { Modal } from './Modal';

export interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface GuideItem {
  title: string;
  description: string;
}

interface ShortcutEntry {
  keys: readonly string[];
  action: string;
}

interface ShortcutGroup {
  heading: string;
  entries: readonly ShortcutEntry[];
}

const QUICK_GUIDE_ITEMS: readonly GuideItem[] = [
  {
    title: 'Drawing, Circle/Stamp Brush, Shading, Bayer Dither & Gradient',
    description:
      'Drag with Pen, Eraser, or Shade (S: Darken/Lighten opaque pixels with optional Hue Shift; hold Alt to invert), or Shift+Click to connect straight lines from your last stroke point. Adjust Brush Size (1-8px) with , / . keys and toggle Square vs. Circle brush tips (3-8px), or capture any active selection into a multi-color Custom Stamp Brush with Alt+B (Esc clears). Press P for Pixel-Perfect 1px strokes, press D for ordered Dither (2x2 or 4x4 25%/50%/75% Bayer textures), use Gradient (F) for Linear/Radial Bayer pixel gradients, or press Y for Mirror Symmetry.',
  },
  {
    title: 'Select (Lasso/Boolean), Free Transform (RotSprite), Crop & Auto Outline',
    description:
      'Use Select (M) with Rect, Ellipse, Freehand Lasso, or Magic Wand (Click: same-color region, Shift+Click: entire connected shape; toggle Contiguous off for Global matching). Combine selections using New / +Add / -Sub modes (or Shift+Drag to add, Alt+Drag outside to subtract), invert masks with Ctrl/Cmd+Shift+I, or capture a selection as a Custom Stamp Brush (Alt+B). Drag the 8 handles around any selection to scale (Shift: lock aspect, Alt: from center) or the top knob to rotate with RotSprite (Shift: snap 15°), press Shift+T for the Free Transform dialog, Shift+K to Crop, or O for Auto Outline.',
  },
  {
    title: 'Color Palettes, Ramps & Harmonies, HSL Sliders & Adjustments',
    description:
      'Manage Foreground & Background color slots (press X to swap, right-click any swatch to set Background) alongside an automatic Recent Colors strip. Pick colors via Hex, native picker, live H/S/L sliders, classic pixel palettes (PICO-8, Sweetie 16, Endesga 32, NES, Game Boy), or live Canvas Colors. Open Ramp in the palette bar to generate Hue-Shifted Shade Ramps (3-9 steps), FG-to-BG blends (HSL Arc or RGB), and Color Harmonies (Comp, Analog, Triad, Split, Tetrad) with Pin/Sync and 1-click Save to Custom Swatches. Use Replace to swap colors, press Ctrl/Cmd+U (or HSL) to batch-adjust Hue/Saturation/Lightness, or click Trace to load a reference guide.',
  },
  {
    title: 'Live Preview, Animation Timeline & Onion Skinning',
    description:
      'Inspect your sprite at crisp 1x/2x/4x/8x scale using the in-preview +/- zoom buttons, presets, or Alt++/- over Checkerboard, Dark, or Light backgrounds in the Live Preview panel. With 2+ tabs open, press Play (Alt+P) to preview tabs as an animation loop with Forward, Reverse, or Ping-Pong playback, adjustable global FPS (1-30), clickable frame timeline chips, and per-frame delay overrides (20-5000ms, Shift+Click +/- for 100ms steps, persisted in .pim.json and exported to Animated GIFs). Toggle Onion Skinning (Alt+O) to see previous (red) and next (blue) frames behind the canvas, or enable 3x3 for seamless tiles.',
  },
  {
    title: 'Layers Panel, Blend Modes & Alpha Lock',
    description:
      'Stack multiple layers below the Color Palette. Drag rows to reorder, Alt+Click the eye icon to solo a layer, click the lock icon for Alpha Lock (paints only over existing opaque pixels), choose Blend Modes (Normal, Multiply, Screen, Overlay, Add), adjust opacity, duplicate, merge down, Flatten all visible layers, or double-click a name to rename.',
  },
  {
    title: 'Multi-Canvas Tabs & Split View',
    description:
      'Open multiple independent canvases with + New (Alt+N) or clone any tab with all its layers using the tab copy icon (Alt+D for the active tab — ideal for animation frames). Drag tabs horizontally to reorder, or drag any other tab onto the top, bottom, left, or right edge of a canvas pane to split up to 8 unique panes (1:1, 1:1:1, 2x2, 4x2, and custom grids). Drag any split pane header onto another pane edge to rearrange panes freely, or press [ / ] to switch.',
  },
  {
    title: 'Auto-Save, Project Files, Sheet/GIF Import & Export',
    description:
      'Your workspace tabs, layers, and split layout auto-save locally in IndexedDB so refreshes restore your session. Use Save (Ctrl/Cmd+S) and Open for portable .pim.json project files. Use Import to load single images, slice Sprite Sheets (Columns x Rows, Spacing, Margin, Skip Empty) into sequential canvas tabs, or decode multi-frame Animated GIFs directly into tabs with automatic FPS detection. Use Export for PNG, SVG, WebP, JPG, multi-size ICO, multi-tab Sprite Sheets (+ JSON metadata), and Animated GIFs — all with optional Trim Transparent and Padding (0-8px).',
  },
];

const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    heading: 'Tools',
    entries: [
      { keys: ['B'], action: 'Pen tool' },
      { keys: ['E'], action: 'Eraser tool' },
      { keys: ['S'], action: 'Shade tool (Darken/Lighten, Alt: invert)' },
      { keys: ['G'], action: 'Flood Fill tool (Contiguous / Global)' },
      { keys: ['F'], action: 'Dither Gradient tool (Linear/Radial, 4x4/2x2 Bayer)' },
      { keys: ['I'], action: 'Eyedropper tool (or Right-Click canvas anytime)' },
      { keys: ['M'], action: 'Select & Move tool (Rect / Ellipse / Lasso / Wand)' },
      { keys: ['L'], action: 'Line tool (Shift: snap 45 deg)' },
      { keys: ['R'], action: 'Rectangle tool (Shift: square)' },
      { keys: ['C'], action: 'Ellipse tool (Shift: circle)' },
      { keys: ['O'], action: 'Apply 1px Auto Outline (4-Way / 8-Way)' },
      { keys: ['X'], action: 'Swap Foreground & Background colors' },
      { keys: ['Y'], action: 'Cycle Mirror Symmetry (Off / H / V / 4-Way)' },
      { keys: [',', '/', '.'], action: 'Decrease / Increase brush size (1-8px)' },
      { keys: ['P'], action: 'Toggle Pixel-Perfect 1px Pen mode' },
      { keys: ['D'], action: 'Toggle ordered Dither mode (2x2 / 4x4 Bayer)' },
    ],
  },
  {
    heading: 'Favorite Colors',
    entries: [
      { keys: ['1', '-', '9'], action: 'Select favorite color slot' },
      { keys: ['Shift', '+', '1-9'], action: 'Save active color to slot' },
    ],
  },
  {
    heading: 'Canvas & History',
    entries: [
      { keys: ['Ctrl/Cmd', '+', 'A'], action: 'Select entire active layer' },
      { keys: ['Ctrl/Cmd', '+', 'Shift', '+', 'I'], action: 'Invert active selection mask' },
      { keys: ['Alt', '+', 'B'], action: 'Capture active selection as Custom Stamp Brush' },
      { keys: ['Ctrl/Cmd', '+', 'C'], action: 'Copy selection or active layer' },
      { keys: ['Ctrl/Cmd', '+', 'X'], action: 'Cut selection or active layer' },
      { keys: ['Ctrl/Cmd', '+', 'V'], action: 'Paste pixels (or external image)' },
      { keys: ['Shift', '+', 'Click'], action: 'Connect straight line (Pen / Eraser / Shade)' },
      { keys: ['Shift', '+', 'H / V'], action: 'Flip selection or layer H / V' },
      { keys: ['Shift', '+', 'L / R'], action: 'Rotate selection or layer 90° CCW / CW' },
      { keys: ['Shift', '+', 'T'], action: 'Free Transform (Scale & RotSprite Rotate)' },
      { keys: ['Shift', '+', 'K'], action: 'Crop canvas to active selection bounds' },
      { keys: ['Ctrl/Cmd', '+', 'U'], action: 'Adjust Hue / Saturation / Lightness (HSL)' },
      { keys: ['Arrows'], action: 'Nudge selection 1px (Shift: 5px)' },
      { keys: ['Enter', '/', 'Del'], action: 'Apply / Delete active selection' },
      { keys: ['Ctrl/Cmd', '+', 'S'], action: 'Save workspace project (.pim.json)' },
      { keys: ['Ctrl/Cmd', '+', 'Z'], action: 'Undo' },
      { keys: ['Ctrl/Cmd', '+', 'Y'], action: 'Redo (or Shift+Z)' },
      { keys: ['Ctrl/Cmd', '+', '+ / -'], action: 'Zoom canvas in / out' },
      { keys: ['Ctrl/Cmd', '+', '0'], action: 'Reset canvas zoom to 100%' },
      { keys: ['Ctrl/Cmd', '+', 'Wheel'], action: 'Zoom canvas (or 2-finger pinch)' },
      { keys: ['Alt', '+', '+ / - / 0'], action: 'Zoom Live Preview in / out / 1x' },
      { keys: ['Alt', '+', 'T'], action: 'Toggle Live Preview 3x3 Tile mode' },
      { keys: ['Alt', '+', 'P'], action: 'Play / Pause tab animation preview' },
      { keys: ['Alt', '+', 'O'], action: 'Toggle Onion Skinning (prev/next tabs)' },
      { keys: ['Space', '+', 'Drag'], action: 'Pan canvas (Middle-Click or 2-finger drag)' },
      { keys: ["'"], action: 'Cycle Major Tile Grid guide (Off / 4 / 8 / 16px)' },
    ],
  },
  {
    heading: 'Tabs & Help',
    entries: [
      { keys: ['['], action: 'Switch to previous canvas tab' },
      { keys: [']'], action: 'Switch to next canvas tab' },
      { keys: ['Alt', '+', 'N'], action: 'Create new canvas tab' },
      { keys: ['Alt', '+', 'D'], action: 'Duplicate active canvas tab (all layers)' },
      { keys: ['Ctrl/Cmd', '+', 'B'], action: 'Toggle right inspector sidebar (or \\)' },
      { keys: ['?'], action: 'Open Help & Shortcuts' },
      { keys: ['Esc'], action: 'Close active dialog' },
    ],
  },
];

/**
 * Interactive Quick Guide and Keyboard Shortcuts reference modal.
 */
export function HelpModal({ isOpen, onClose }: HelpModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      title="Help & Keyboard Shortcuts"
      titleId="help-modal-title"
      closeLabel="Close Help Dialog"
      wide
      onClose={onClose}
      footer={
        <button type="button" className="btn-primary" onClick={onClose}>
          Got It
        </button>
      }
    >
      <div className="modal-grid">
        <div className="help-column">
          <h3 className="help-section-title">Quick Guide</h3>
          <div className="help-guide-list">
            {QUICK_GUIDE_ITEMS.map((item) => (
              <div key={item.title} className="help-guide-item">
                <h4 className="help-guide-title">{item.title}</h4>
                <p className="help-guide-desc">{item.description}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="help-column">
          <h3 className="help-section-title">Keyboard Shortcuts</h3>
          <div className="shortcut-groups">
            {SHORTCUT_GROUPS.map((group) => (
              <div key={group.heading} className="shortcut-group">
                <h4 className="shortcut-group-heading">{group.heading}</h4>
                <div className="shortcut-list">
                  {group.entries.map((entry) => (
                    <div key={entry.action} className="shortcut-row">
                      <span className="shortcut-action">{entry.action}</span>
                      <span className="shortcut-keys">
                        {entry.keys.map((token, idx) =>
                          token === '+' || token === '-' ? (
                            <span key={`${token}-${idx}`} className="shortcut-sep">
                              {token}
                            </span>
                          ) : (
                            <kbd key={`${token}-${idx}`} className="kbd-chip">
                              {token}
                            </kbd>
                          ),
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
