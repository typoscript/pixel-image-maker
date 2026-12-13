import { describe, expect, it } from 'vitest';
import {
  computeTwoFingerMetrics,
  resolvePinchZoomStep,
} from '../touchGestures';

describe('touchGestures', () => {
  it('computes midpoint and distance between two touch points', () => {
    const metrics = computeTwoFingerMetrics({ x: 10, y: 20 }, { x: 13, y: 24 });
    expect(metrics.centerX).toBe(11.5);
    expect(metrics.centerY).toBe(22);
    expect(metrics.distance).toBe(5);
  });

  it('resolves discrete pinch zoom steps with deadband hysteresis', () => {
    // Within deadband -> 0
    expect(resolvePinchZoomStep(100, 110)).toBe(0);
    expect(resolvePinchZoomStep(100, 90)).toBe(0);

    // Spread apart -> zoom in (+1)
    expect(resolvePinchZoomStep(100, 125)).toBe(1);

    // Pinch together -> zoom out (-1)
    expect(resolvePinchZoomStep(100, 78)).toBe(-1);

    // Degenerate distances -> 0
    expect(resolvePinchZoomStep(0, 100)).toBe(0);
    expect(resolvePinchZoomStep(100, 0)).toBe(0);
  });
});
