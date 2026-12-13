import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_CHECKERBOARD_COLORS,
  renderPixelBufferToCanvas,
} from '../engine/canvasRenderer';
import type { HexColor, PixelBuffer } from '../types';

export interface LivePreviewPanelProps {
  buffer: PixelBuffer;
}

type PreviewScale = 1 | 2 | 4;
type PreviewBackground = 'checker' | 'dark' | 'light';

const PREVIEW_SCALES: readonly PreviewScale[] = [1, 2, 4];

const BACKGROUND_OPTIONS: readonly {
  id: PreviewBackground;
  label: string;
  colors: readonly [HexColor, HexColor];
}[] = [
  { id: 'checker', label: 'Grid', colors: DEFAULT_CHECKERBOARD_COLORS },
  { id: 'dark', label: 'Dark', colors: ['#111827', '#111827'] },
  { id: 'light', label: 'Light', colors: ['#ffffff', '#ffffff'] },
];

/**
 * Compact sidebar Live Preview panel rendering the composited canvas at crisp
 * integer scales (`1x`, `2x`, `4x`) over Checkerboard, Dark, or Light backgrounds.
 */
export function LivePreviewPanel({ buffer }: LivePreviewPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scale, setScale] = useState<PreviewScale>(2);
  const [background, setBackground] = useState<PreviewBackground>('checker');
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);

  const selectedBg =
    BACKGROUND_OPTIONS.find((item) => item.id === background) ??
    BACKGROUND_OPTIONS[0]!;

  useEffect(() => {
    if (isCollapsed) {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    renderPixelBufferToCanvas(ctx, buffer, {
      pixelScale: scale,
      showGrid: false,
      checkerboardColors: selectedBg.colors,
    });
  }, [buffer, scale, selectedBg, isCollapsed]);

  const renderedWidth = buffer.width * scale;
  const renderedHeight = buffer.height * scale;

  return (
    <section className="panel-card" aria-label="Live Preview">
      <div className="panel-header">
        <h2 className="panel-title">Live Preview</h2>
        <div className="preview-header-actions">
          <span className="panel-badge">
            {renderedWidth}x{renderedHeight}
          </span>
          <button
            type="button"
            className="link-action-btn"
            aria-expanded={!isCollapsed}
            title={isCollapsed ? 'Expand Live Preview' : 'Collapse Live Preview'}
            onClick={() => setIsCollapsed((prev) => !prev)}
          >
            {isCollapsed ? 'Show' : 'Hide'}
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <>
          <div
            className={`live-preview-stage is-bg-${background}`}
            aria-label={`Live preview at ${scale}x scale`}
          >
            <canvas
              ref={canvasRef}
              className="live-preview-canvas"
              style={{
                width: `${renderedWidth}px`,
                height: `${renderedHeight}px`,
              }}
            />
          </div>

          <div className="preview-controls-row">
            <div className="preview-pill-group" role="group" aria-label="Preview Scale">
              {PREVIEW_SCALES.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`preview-pill-btn ${scale === option ? 'is-active' : ''}`}
                  aria-pressed={scale === option}
                  title={`Display live preview at ${option}x (${buffer.width * option}x${buffer.height * option} px)`}
                  onClick={() => setScale(option)}
                >
                  {option}x
                </button>
              ))}
            </div>

            <div className="preview-pill-group" role="group" aria-label="Preview Background">
              {BACKGROUND_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={`preview-pill-btn ${background === option.id ? 'is-active' : ''}`}
                  aria-pressed={background === option.id}
                  title={`Preview on ${option.label} background`}
                  onClick={() => setBackground(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
