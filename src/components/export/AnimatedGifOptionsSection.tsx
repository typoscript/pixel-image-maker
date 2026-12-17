import {
  MAX_ANIMATION_FPS,
  MIN_ANIMATION_FPS,
  fpsToGifDelayCentiseconds,
} from '../../engine/gifExporter';
import { GIF_FPS_PRESETS } from './exportModalUtils';

export interface AnimatedGifOptionsSectionProps {
  fps: number;
  loopInfinite: boolean;
  onChangeFps: (fps: number) => void;
  onChangeLoopInfinite: (loopInfinite: boolean) => void;
}

/**
 * Frame rate (FPS presets + slider) and playback loop controls for Animated GIF export.
 */
export function AnimatedGifOptionsSection({
  fps,
  loopInfinite,
  onChangeFps,
  onChangeLoopInfinite,
}: AnimatedGifOptionsSectionProps) {
  const delayMs = fpsToGifDelayCentiseconds(fps) * 10;

  return (
    <div className="export-sheet-box" aria-label="Animated GIF Options">
      <div className="field-group">
        <div className="panel-header">
          <span className="field-label">Frame Rate</span>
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
