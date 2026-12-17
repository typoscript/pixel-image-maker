import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_CHECKERBOARD_COLORS,
  renderPixelBufferToCanvas,
  renderTiledPixelBufferToCanvas,
} from '../engine/canvasRenderer';
import {
  MAX_ANIMATION_FPS,
  MIN_ANIMATION_FPS,
  buildPlaybackSequenceIndices,
  clampFrameDurationMs,
  getEffectiveFrameDurationMs,
} from '../engine/gifExporter';
import { compositeLayers } from '../engine/layers';
import { useCanvasWheelZoom } from '../hooks/useCanvasWheelZoom';
import { LIVE_PREVIEW_SCALES } from '../hooks/useEditorPreferences';
import { MAX_FRAME_DURATION_MS, MIN_FRAME_DURATION_MS } from '../types';
import type {
  AnimationDirection,
  CanvasDocument,
  HexColor,
  LivePreviewScale,
  PixelBuffer,
} from '../types';

const DIRECTION_LABELS: Record<AnimationDirection, { icon: string; name: string }> = {
  forward: { icon: '→', name: 'Forward' },
  reverse: { icon: '←', name: 'Reverse' },
  'ping-pong': { icon: '⇄', name: 'Ping-Pong' },
};

export interface LivePreviewPanelProps {
  buffer: PixelBuffer;
  documents: readonly CanvasDocument[];
  activeDocumentId: string;
  scale: LivePreviewScale;
  isTiled: boolean;
  animationFps: number;
  animationDirection: AnimationDirection;
  isAnimationPlaying: boolean;
  canWrapLayer?: boolean;
  onChangeScale: (scale: LivePreviewScale) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToggleTiled: () => void;
  onChangeAnimationFps: (fps: number) => void;
  onCycleAnimationDirection: () => void;
  onToggleAnimationPlaying: () => void;
  onStopAnimation: () => void;
  onSelectDocument?: (documentId: string) => void;
  onChangeDocumentFrameDuration?: (
    documentId: string,
    durationMs: number | undefined,
  ) => void;
  onWrapOffset?: (deltaX: number, deltaY: number) => void;
}

type PreviewBackground = 'checker' | 'dark' | 'light';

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
 * integer scales (`1x`, `2x`, `4x`, `8x`) over Checkerboard, Dark, or Light backgrounds,
 * with inline `+/-` zoom controls, keyboard zoom (`Alt + +/-/0`), Ctrl/Cmd+Wheel zoom,
 * `3x3` seamless tilemap preview (`Alt+T`), multi-tab frame animation playback (`Alt+P`),
 * and cyclic wrap-offset tools.
 */
export function LivePreviewPanel({
  buffer,
  documents,
  activeDocumentId,
  scale,
  isTiled,
  animationFps,
  animationDirection,
  isAnimationPlaying,
  canWrapLayer = true,
  onChangeScale,
  onZoomIn,
  onZoomOut,
  onToggleTiled,
  onChangeAnimationFps,
  onCycleAnimationDirection,
  onToggleAnimationPlaying,
  onStopAnimation,
  onSelectDocument,
  onChangeDocumentFrameDuration,
  onWrapOffset,
}: LivePreviewPanelProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [background, setBackground] = useState<PreviewBackground>('checker');
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [playStepIndex, setPlayStepIndex] = useState<number>(0);

  useCanvasWheelZoom(stageRef, onZoomIn, onZoomOut);

  const canAnimate = documents.length > 1;
  const activeTabIndex = Math.max(
    0,
    documents.findIndex((doc) => doc.id === activeDocumentId),
  );
  const effectivePlaying = isAnimationPlaying && canAnimate && !isCollapsed;

  const playbackSequence = useMemo(
    () => buildPlaybackSequenceIndices(documents.length, animationDirection),
    [documents.length, animationDirection],
  );

  // Automatically stop playback if tabs drop below 2.
  useEffect(() => {
    if (!canAnimate && isAnimationPlaying) {
      onStopAnimation();
    }
  }, [canAnimate, isAnimationPlaying, onStopAnimation]);

  // Sync playhead to the active tab whenever playback stops or sequence changes.
  useEffect(() => {
    if (!effectivePlaying) {
      const seqPos = playbackSequence.indexOf(activeTabIndex);
      setPlayStepIndex(seqPos >= 0 ? seqPos : 0);
    }
  }, [effectivePlaying, activeTabIndex, playbackSequence]);

  // Composite all tab frames only while multi-tab animation playback is running.
  const animationFrames = useMemo<PixelBuffer[]>(() => {
    if (!effectivePlaying) {
      return [];
    }
    return documents.map((doc) =>
      doc.id === activeDocumentId ? buffer : compositeLayers(doc.history.present),
    );
  }, [effectivePlaying, documents, activeDocumentId, buffer]);

  const safeStepIndex =
    playbackSequence.length > 0 ? playStepIndex % playbackSequence.length : 0;
  const playingDocIndex = playbackSequence[safeStepIndex] ?? 0;

  useEffect(() => {
    if (!effectivePlaying || playbackSequence.length <= 1) {
      return;
    }
    const currentDoc = documents[playingDocIndex];
    const delayMs = getEffectiveFrameDurationMs(
      currentDoc?.frameDurationMs,
      animationFps,
    );
    const timer = window.setTimeout(() => {
      setPlayStepIndex((prev) => (prev + 1) % playbackSequence.length);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [
    effectivePlaying,
    playbackSequence.length,
    playingDocIndex,
    documents,
    animationFps,
  ]);

  const clampedFrameIndex =
    animationFrames.length > 0
      ? Math.min(playingDocIndex, animationFrames.length - 1)
      : 0;
  const displayBuffer =
    effectivePlaying && animationFrames[clampedFrameIndex]
      ? animationFrames[clampedFrameIndex]!
      : buffer;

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
      renderTiledPixelBufferToCanvas(ctx, displayBuffer, renderOptions, 3, 3);
    } else {
      renderPixelBufferToCanvas(ctx, displayBuffer, renderOptions);
    }
  }, [displayBuffer, scale, isTiled, selectedBg, isCollapsed]);

  const tileMultiplier = isTiled ? 3 : 1;
  const renderedWidth = displayBuffer.width * tileMultiplier * scale;
  const renderedHeight = displayBuffer.height * tileMultiplier * scale;
  const currentFrameNumber = effectivePlaying
    ? clampedFrameIndex + 1
    : activeTabIndex + 1;

  const activeDoc = documents[activeTabIndex];
  const activeFrameEffectiveMs = getEffectiveFrameDurationMs(
    activeDoc?.frameDurationMs,
    animationFps,
  );
  const hasActiveCustomDuration = activeDoc?.frameDurationMs !== undefined;
  const dirInfo = DIRECTION_LABELS[animationDirection];

  const minScale = LIVE_PREVIEW_SCALES[0] ?? 1;
  const maxScale = LIVE_PREVIEW_SCALES[LIVE_PREVIEW_SCALES.length - 1] ?? 8;
  const canZoomOut = scale > minScale;
  const canZoomIn = scale < maxScale;

  return (
    <section className="panel-card" aria-label="Live Preview">
      <div className="panel-header">
        <h2 className="panel-title">Live Preview</h2>
        <div className="preview-header-actions">
          <span className="panel-badge">
            {effectivePlaying
              ? `F${currentFrameNumber}/${documents.length} · ${animationFps}fps`
              : isTiled
                ? `3x3 · ${renderedWidth}x${renderedHeight}`
                : `${renderedWidth}x${renderedHeight}`}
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
            ref={stageRef}
            className={`live-preview-stage is-bg-${background}`}
            title="Use +/- buttons, Ctrl/Cmd+Wheel, or Alt++/- to zoom Live Preview"
            aria-label={
              effectivePlaying
                ? `Playing animation frame ${currentFrameNumber} of ${documents.length} at ${animationFps} FPS`
                : isTiled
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
            <div
              className="preview-zoom-bar"
              role="group"
              aria-label="Preview Zoom and Scale"
            >
              <button
                type="button"
                className="preview-zoom-step-btn"
                disabled={!canZoomOut}
                aria-label="Zoom Out Live Preview"
                title="Zoom Out Live Preview (Alt+-)"
                onClick={onZoomOut}
              >
                -
              </button>
              <div className="preview-scale-pills">
                {LIVE_PREVIEW_SCALES.map((option) => (
                  <button
                    key={option}
                    type="button"
                    className={`preview-pill-btn ${scale === option ? 'is-active' : ''}`}
                    aria-pressed={scale === option}
                    title={`Display live preview at ${option}x (Alt++ / Alt+- / Alt+0)`}
                    onClick={() => onChangeScale(option)}
                  >
                    {option}x
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="preview-zoom-step-btn"
                disabled={!canZoomIn}
                aria-label="Zoom In Live Preview"
                title="Zoom In Live Preview (Alt++)"
                onClick={onZoomIn}
              >
                +
              </button>
            </div>

            <div className="preview-bg-tile-row">
              <div
                className="preview-pill-group"
                role="group"
                aria-label="Preview Background"
              >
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

              <button
                type="button"
                className={`preview-tile-toggle-btn ${isTiled ? 'is-active' : ''}`}
                aria-pressed={isTiled}
                title="Toggle 3x3 Seamless Tilemap Preview (Alt+T)"
                onClick={onToggleTiled}
              >
                3x3
              </button>
            </div>
          </div>

          {canAnimate && (
            <div className="preview-timeline-section">
              <div
                className="preview-anim-bar"
                role="group"
                aria-label="Frame Animation Playback"
              >
                <button
                  type="button"
                  className={`preview-anim-play-btn ${effectivePlaying ? 'is-active' : ''}`}
                  aria-pressed={effectivePlaying}
                  title={
                    effectivePlaying
                      ? 'Pause tab animation preview (Alt+P)'
                      : `Play all ${documents.length} tabs as an animation loop (Alt+P)`
                  }
                  onClick={onToggleAnimationPlaying}
                >
                  {effectivePlaying ? '⏸ Pause' : '▶ Play'}
                </button>

                <button
                  type="button"
                  className={`preview-anim-dir-btn ${animationDirection !== 'forward' ? 'is-active' : ''}`}
                  title={`Playback Direction: ${dirInfo.name} - Click to cycle (Forward -> Reverse -> Ping-Pong)`}
                  aria-label={`Animation direction ${dirInfo.name}, click to cycle`}
                  onClick={onCycleAnimationDirection}
                >
                  {dirInfo.icon}
                </button>

                <div className="preview-fps-stepper" aria-label="Animation FPS">
                  <button
                    type="button"
                    className="preview-fps-btn"
                    disabled={animationFps <= MIN_ANIMATION_FPS}
                    aria-label="Decrease Animation FPS"
                    title="Decrease global FPS"
                    onClick={() => onChangeAnimationFps(animationFps - 1)}
                  >
                    -
                  </button>
                  <span className="preview-fps-readout" title="Global default FPS (1-30)">
                    {animationFps}fps
                  </span>
                  <button
                    type="button"
                    className="preview-fps-btn"
                    disabled={animationFps >= MAX_ANIMATION_FPS}
                    aria-label="Increase Animation FPS"
                    title="Increase global FPS"
                    onClick={() => onChangeAnimationFps(animationFps + 1)}
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="preview-timeline-strip" role="listbox" aria-label="Animation Frames">
                {documents.map((doc, idx) => {
                  const isCurrentPlayhead = effectivePlaying
                    ? idx === clampedFrameIndex
                    : doc.id === activeDocumentId;
                  const hasCustomMs = doc.frameDurationMs !== undefined;
                  const effectiveMs = getEffectiveFrameDurationMs(
                    doc.frameDurationMs,
                    animationFps,
                  );
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      role="option"
                      aria-selected={isCurrentPlayhead}
                      className={`preview-frame-chip ${isCurrentPlayhead ? 'is-active' : ''} ${
                        hasCustomMs ? 'has-custom-delay' : ''
                      }`.trim()}
                      title={`Frame ${idx + 1}: ${doc.name} (${effectiveMs}ms${hasCustomMs ? ' custom' : ' auto'})`}
                      onClick={() => {
                        if (onSelectDocument) {
                          onStopAnimation();
                          onSelectDocument(doc.id);
                        }
                      }}
                    >
                      <span className="preview-frame-chip-num">F{idx + 1}</span>
                      {hasCustomMs && (
                        <span className="preview-frame-chip-ms">{doc.frameDurationMs}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {activeDoc && onChangeDocumentFrameDuration && (
                <div
                  className="preview-frame-duration-row"
                  role="group"
                  aria-label="Active Frame Duration"
                >
                  <span className="preview-duration-label" title={`Frame duration for ${activeDoc.name}`}>
                    F{activeTabIndex + 1} Delay
                  </span>
                  <div className="preview-duration-controls">
                    <button
                      type="button"
                      className="preview-fps-btn"
                      disabled={activeFrameEffectiveMs <= MIN_FRAME_DURATION_MS}
                      aria-label="Decrease Active Frame Delay"
                      title="Decrease delay by 20ms (Shift: 100ms)"
                      onClick={(event) => {
                        const step = event.shiftKey ? 100 : 20;
                        onChangeDocumentFrameDuration(
                          activeDoc.id,
                          clampFrameDurationMs(activeFrameEffectiveMs - step),
                        );
                      }}
                    >
                      -
                    </button>
                    <span
                      className={`preview-duration-readout ${hasActiveCustomDuration ? 'is-custom' : ''}`}
                      title={
                        hasActiveCustomDuration
                          ? `Custom override (${activeFrameEffectiveMs}ms)`
                          : `Auto from ${animationFps} FPS (${activeFrameEffectiveMs}ms)`
                      }
                    >
                      {activeFrameEffectiveMs}ms
                    </span>
                    <button
                      type="button"
                      className="preview-fps-btn"
                      disabled={activeFrameEffectiveMs >= MAX_FRAME_DURATION_MS}
                      aria-label="Increase Active Frame Delay"
                      title="Increase delay by 20ms (Shift: 100ms)"
                      onClick={(event) => {
                        const step = event.shiftKey ? 100 : 20;
                        onChangeDocumentFrameDuration(
                          activeDoc.id,
                          clampFrameDurationMs(activeFrameEffectiveMs + step),
                        );
                      }}
                    >
                      +
                    </button>
                    {hasActiveCustomDuration && (
                      <button
                        type="button"
                        className="preview-duration-reset-btn"
                        title="Reset frame delay to global FPS"
                        onClick={() =>
                          onChangeDocumentFrameDuration(activeDoc.id, undefined)
                        }
                      >
                        Auto
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {isTiled && onWrapOffset && (
            <div
              className="tile-wrap-bar"
              role="group"
              aria-label="Seamless Tile Wrap Offset"
            >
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
