import {
  MAX_ANIMATION_FPS,
  MIN_ANIMATION_FPS,
  fpsToGifDelayCentiseconds,
} from '../../engine/gifExporter';
import type { AnimationDirection } from '../../types';
import { GIF_FPS_PRESETS } from './exportModalUtils';

const DIRECTION_OPTIONS: readonly { value: AnimationDirection; label: string }[] = [
  { value: 'forward', label: 'Forward →' },
  { value: 'reverse', label: 'Reverse ←' },
  { value: 'ping-pong', label: 'Ping-Pong ⇄' },
];

export interface AnimatedGifOptionsSectionProps {
  fps: number;
  direction: AnimationDirection;
  loopInfinite: boolean;
  customTimingFrameCount: number;
  totalLoopDurationMs: number;
  onChangeFps: (fps: number) => void;
  onChangeDirection: (direction: AnimationDirection) => void;
  onChangeLoopInfinite: (loopInfinite: boolean) => void;
}

/**
 * Frame rate (FPS presets + slider), direction (Forward / Reverse / Ping-Pong),
 * and playback loop controls for Animated GIF export.
 */
export function AnimatedGifOptionsSection({
  fps,
  direction,
  loopInfinite,
  customTimingFrameCount,
  totalLoopDurationMs,
  onChangeFps,
  onChangeDirection,
  onChangeLoopInfinite,
}: AnimatedGifOptionsSectionProps) {
  const delayMs = fpsToGifDelayCentiseconds(fps) * 10;
  const totalSeconds = (totalLoopDurationMs / 1000).toFixed(2);

  return (
    <div className="export-sheet-box" aria-label="Animated GIF Options">
      <div className="field-group">
        <div className="panel-header">
          <span className="field-label">Default Frame Rate</span>
          <span className="panel-badge">
            {fps} FPS · {delayMs}ms
          </span>
        </div>
        <div className="padding-grid" role="group" aria-label="GIF Frame Rate Presets">
          {GIF_FPS_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className={`preset-btn ${fps === preset ? 'is-active' : ''}`}
              aria-pressed={fps === preset}
              onClick={() => onChangeFps(preset)}
            >
              {preset}fps
            </button>
          ))}
        </div>
        <input
          type="range"
          className="range-slider"
          min={MIN_ANIMATION_FPS}
          max={MAX_ANIMATION_FPS}
          step={1}
          value={fps}
          aria-label="Animated GIF FPS"
          onChange={(event) => onChangeFps(Number(event.target.value))}
        />
        {customTimingFrameCount > 0 && (
          <p className="import-mode-note">
            Preserving custom delays on <strong>{customTimingFrameCount}</strong> frame
            {customTimingFrameCount === 1 ? '' : 's'} · Total cycle: <strong>{totalSeconds}s</strong>
          </p>
        )}
      </div>

      <div className="field-group">
        <span className="field-label">Playback Direction</span>
        <div className="segmented-control" role="group" aria-label="GIF Playback Direction">
          {DIRECTION_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`segmented-btn ${direction === option.value ? 'is-active' : ''}`}
              aria-pressed={direction === option.value}
              onClick={() => onChangeDirection(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="field-group">
        <span className="field-label">Playback Loop</span>
        <div className="segmented-control" role="group" aria-label="GIF Loop Mode">
          <button
            type="button"
            className={`segmented-btn ${loopInfinite ? 'is-active' : ''}`}
            aria-pressed={loopInfinite}
            onClick={() => onChangeLoopInfinite(true)}
          >
            Infinite Loop
          </button>
          <button
            type="button"
            className={`segmented-btn ${!loopInfinite ? 'is-active' : ''}`}
            aria-pressed={!loopInfinite}
            onClick={() => onChangeLoopInfinite(false)}
          >
            Play Once
          </button>
        </div>
      </div>
    </div>
  );
}
