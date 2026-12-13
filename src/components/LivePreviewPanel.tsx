import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_CHECKERBOARD_COLORS,
  renderPixelBufferToCanvas,
  renderTiledPixelBufferToCanvas,
} from '../engine/canvasRenderer';
import type { HexColor, PixelBuffer } from '../types';

export interface LivePreviewPanelProps {
  buffer: PixelBuffer;
  canWrapLayer?: boolean;
  onWrapOffset?: (deltaX: number, deltaY: number) => void;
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
 * integer scales (`1x`, `2x`, `4x`) over Checkerboard, Dark, or Light backgrounds,
 * with a `3x3` seamless tilemap preview toggle and cyclic wrap-offset tools.
 */
export function LivePreviewPanel({
  buffer,
  canWrapLayer = true,
  onWrapOffset,
}: LivePreviewPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scale, setScale] = useState<PreviewScale>(2);
  const [isTiled, setIsTiled] = useState<boolean>(false);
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

    const renderOptions = {
      pixelScale: scale,
      showGrid: false,
      checkerboardColors: selectedBg.colors,
    };

    if (isTiled) {
      renderTiledPixelBufferToCanvas(ctx, buffer, renderOptions, 3, 3);
    } else {
      renderPixelBufferToCanvas(ctx, buffer, renderOptions);
    }
  }, [buffer, scale, isTiled, selectedBg, isCollapsed]);

  const tileMultiplier = isTiled ? 3 : 1;
  const renderedWidth = buffer.width * tileMultiplier * scale;
  const renderedHeight = buffer.height * tileMultiplier * scale;

  const handleToggleTiled = (): void => {
    setIsTiled((prev) => {
      const next = !prev;
      if (next && Math.max(buffer.width, buffer.height) * 3 * scale > 216) {
        setScale(1);
      }
      return next;
    });
  };

  return (
    <section className="panel-card" aria-label="Live Preview">
      <div className="panel-header">
        <h2 className="panel-title">Live Preview</h2>
        <div className="preview-header-actions">
          <span className="panel-badge">
            {isTiled ? `3x3 · ${renderedWidth}x${renderedHeight}` : `${renderedWidth}x${renderedHeight}`}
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
            aria-label={
              isTiled
                ? `3x3 seamless tile preview at ${scale}x scale`
                : `Live preview at ${scale}x scale`
            }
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
            <div className="preview-pill-group" role="group" aria-label="Preview Scale and Tile Mode">
              {PREVIEW_SCALES.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`preview-pill-btn ${scale === option ? 'is-active' : ''}`}
                  aria-pressed={scale === option}
                  title={`Display live preview at ${option}x (${buffer.width * tileMultiplier * option}x${buffer.height * tileMultiplier * option} px)`}
                  onClick={() => setScale(option)}
                >
                  {option}x
                </button>
              ))}
              <button
                type="button"
                className={`preview-pill-btn ${isTiled ? 'is-active' : ''}`}
                aria-pressed={isTiled}
                title="Toggle 3x3 Seamless Tilemap Preview to inspect repeating edges"
                onClick={handleToggleTiled}
              >
                3x3
              </button>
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

          {isTiled && onWrapOffset && (
            <div className="tile-wrap-bar" role="group" aria-label="Seamless Tile Wrap Offset">
              <button
                type="button"
                className="tile-wrap-half-btn"
                disabled={!canWrapLayer}
                title={`Wrap active layer by 50% (+${Math.floor(buffer.width / 2)}, +${Math.floor(buffer.height / 2)} px) to center tile seams for easy editing`}
                onClick={() =>
                  onWrapOffset(
                    Math.floor(buffer.width / 2),
                    Math.floor(buffer.height / 2),
                  )
                }
              >
                Wrap 50%
              </button>

              <div className="tile-wrap-arrows">
                <button
                  type="button"
                  className="tile-wrap-arrow-btn"
                  disabled={!canWrapLayer}
                  aria-label="Wrap Layer Left 1px"
                  title="Wrap active layer 1px left"
                  onClick={() => onWrapOffset(-1, 0)}
                >
                  ←
                </button>
                <button
                  type="button"
                  className="tile-wrap-arrow-btn"
                  disabled={!canWrapLayer}
                  aria-label="Wrap Layer Up 1px"
                  title="Wrap active layer 1px up"
                  onClick={() => onWrapOffset(0, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="tile-wrap-arrow-btn"
                  disabled={!canWrapLayer}
                  aria-label="Wrap Layer Down 1px"
                  title="Wrap active layer 1px down"
                  onClick={() => onWrapOffset(0, 1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="tile-wrap-arrow-btn"
                  disabled={!canWrapLayer}
                  aria-label="Wrap Layer Right 1px"
                  title="Wrap active layer 1px right"
                  onClick={() => onWrapOffset(1, 0)}
                >
                  →
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
