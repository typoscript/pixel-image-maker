import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

const DEFAULT_WHEEL_ZOOM_THRESHOLD = 24;

/**
 * Intercepts `Ctrl/Cmd + Wheel` (including trackpad pinch gestures) on a container
 * element to drive canvas-only zoom without triggering browser page zoom.
 */
export function useCanvasWheelZoom(
  containerRef: RefObject<HTMLElement | null>,
  onZoomIn?: () => void,
  onZoomOut?: () => void,
  threshold: number = DEFAULT_WHEEL_ZOOM_THRESHOLD,
): void {
  const deltaAccumulatorRef = useRef<number>(0);

  useEffect(() => {
    const element = containerRef.current;
    if (!element || (!onZoomIn && !onZoomOut)) {
      return;
    }

    const handleWheel = (event: WheelEvent): void => {
      if (!event.ctrlKey && !event.metaKey) {
        return;
      }

      event.preventDefault();
      if (event.deltaY === 0) {
        return;
      }

      if (
        deltaAccumulatorRef.current !== 0 &&
        Math.sign(deltaAccumulatorRef.current) !== Math.sign(event.deltaY)
      ) {
        deltaAccumulatorRef.current = 0;
      }

      deltaAccumulatorRef.current += event.deltaY;

      if (Math.abs(deltaAccumulatorRef.current) >= threshold) {
        if (deltaAccumulatorRef.current < 0) {
          onZoomIn?.();
        } else {
          onZoomOut?.();
        }
        deltaAccumulatorRef.current = 0;
      }
    };

    element.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', handleWheel);
      deltaAccumulatorRef.current = 0;
    };
  }, [containerRef, onZoomIn, onZoomOut, threshold]);
}
