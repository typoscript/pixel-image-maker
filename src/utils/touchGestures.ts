/**
 * Pure TypeScript multi-touch gesture math utilities for two-finger panning
 * and discrete pinch-to-zoom stepping (zero React dependencies).
 */

export interface TouchPoint {
  x: number;
  y: number;
}

export interface TwoFingerMetrics {
  centerX: number;
  centerY: number;
  distance: number;
}

export const DEFAULT_PINCH_ZOOM_IN_RATIO = 1.24;
export const DEFAULT_PINCH_ZOOM_OUT_RATIO = 0.8;

/**
 * Computes the midpoint and Euclidean distance between two touch coordinates.
 */
export function computeTwoFingerMetrics(
  a: TouchPoint,
  b: TouchPoint,
): TwoFingerMetrics {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    centerX: (a.x + b.x) / 2,
    centerY: (a.y + b.y) / 2,
    distance: Math.hypot(dx, dy),
  };
}

/**
 * Determines whether a two-finger pinch distance ratio crosses the step threshold
 * to trigger zoom-in (`1`) or zoom-out (`-1`), returning `0` within the deadband.
 */
export function resolvePinchZoomStep(
  anchorDistance: number,
  currentDistance: number,
  zoomInRatio: number = DEFAULT_PINCH_ZOOM_IN_RATIO,
  zoomOutRatio: number = DEFAULT_PINCH_ZOOM_OUT_RATIO,
): -1 | 0 | 1 {
  if (
    !Number.isFinite(anchorDistance) ||
    !Number.isFinite(currentDistance) ||
    anchorDistance <= 1 ||
    currentDistance <= 1
  ) {
    return 0;
  }

  const ratio = currentDistance / anchorDistance;
  if (ratio >= zoomInRatio) {
    return 1;
  }
  if (ratio <= zoomOutRatio) {
    return -1;
  }
  return 0;
}
