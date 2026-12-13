import { useCallback, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import {
  computeTwoFingerMetrics,
  resolvePinchZoomStep,
} from '../utils/touchGestures';
import type { TouchPoint } from '../utils/touchGestures';

export interface UseCanvasTouchGesturesOptions {
  viewportRef: RefObject<HTMLDivElement | null>;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onCancelActiveDrawing: () => void;
}

export interface UseCanvasTouchGesturesResult {
  isTouchGesturing: boolean;
  isTouchGestureActive: () => boolean;
  handleTouchPointerDownCapture: (event: ReactPointerEvent<HTMLDivElement>) => void;
  handleTouchPointerMoveCapture: (event: ReactPointerEvent<HTMLDivElement>) => void;
  handleTouchPointerUpCapture: (event: ReactPointerEvent<HTMLDivElement>) => void;
  handleTouchPointerCancelCapture: (event: ReactPointerEvent<HTMLDivElement>) => void;
}

/**
 * Enables two-finger pinch-to-zoom and two-finger panning on touchscreens
 * while automatically cancelling accidental single-pixel taps from the first finger
 * as soon as the second finger touches down.
 */
export function useCanvasTouchGestures({
  viewportRef,
  onZoomIn,
  onZoomOut,
  onCancelActiveDrawing,
}: UseCanvasTouchGesturesOptions): UseCanvasTouchGesturesResult {
  const [isTouchGesturing, setIsTouchGesturing] = useState<boolean>(false);

  const activeTouchesRef = useRef<Map<number, TouchPoint>>(new Map());
  const isGesturingRef = useRef<boolean>(false);
  const lastCenterRef = useRef<TouchPoint | null>(null);
  const pinchAnchorDistanceRef = useRef<number | null>(null);

  const getFirstTwoTouches = (): [TouchPoint, TouchPoint] | null => {
    const iterator = activeTouchesRef.current.values();
    const first = iterator.next().value;
    const second = iterator.next().value;
    if (!first || !second) {
      return null;
    }
    return [first, second];
  };

  const isTouchGestureActive = useCallback(() => isGesturingRef.current, []);

  const handleTouchPointerDownCapture = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.pointerType !== 'touch') {
        return;
      }

      activeTouchesRef.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });

      if (activeTouchesRef.current.size >= 2) {
        if (!isGesturingRef.current) {
          isGesturingRef.current = true;
          setIsTouchGesturing(true);
          onCancelActiveDrawing();
        }

        const pair = getFirstTwoTouches();
        if (pair) {
          const metrics = computeTwoFingerMetrics(pair[0], pair[1]);
          lastCenterRef.current = { x: metrics.centerX, y: metrics.centerY };
          pinchAnchorDistanceRef.current = metrics.distance;
        }
      }
    },
    [onCancelActiveDrawing],
  );

  const handleTouchPointerMoveCapture = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.pointerType !== 'touch') {
        return;
      }
      if (!activeTouchesRef.current.has(event.pointerId)) {
        return;
      }

      activeTouchesRef.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });

      if (activeTouchesRef.current.size < 2) {
        return;
      }

      const viewport = viewportRef.current;
      const pair = getFirstTwoTouches();
      if (!viewport || !pair) {
        return;
      }

      event.preventDefault();
      const metrics = computeTwoFingerMetrics(pair[0], pair[1]);

      if (lastCenterRef.current) {
        const deltaX = metrics.centerX - lastCenterRef.current.x;
        const deltaY = metrics.centerY - lastCenterRef.current.y;
        viewport.scrollLeft -= deltaX;
        viewport.scrollTop -= deltaY;
      }
      lastCenterRef.current = { x: metrics.centerX, y: metrics.centerY };

      if (pinchAnchorDistanceRef.current !== null) {
        const zoomStep = resolvePinchZoomStep(
          pinchAnchorDistanceRef.current,
          metrics.distance,
        );
        if (zoomStep === 1) {
          onZoomIn?.();
          pinchAnchorDistanceRef.current = metrics.distance;
        } else if (zoomStep === -1) {
          onZoomOut?.();
          pinchAnchorDistanceRef.current = metrics.distance;
        }
      } else {
        pinchAnchorDistanceRef.current = metrics.distance;
      }
    },
    [viewportRef, onZoomIn, onZoomOut],
  );

  const releaseTouchPointer = useCallback((pointerId: number) => {
    if (!activeTouchesRef.current.has(pointerId)) {
      return;
    }
    activeTouchesRef.current.delete(pointerId);

    if (activeTouchesRef.current.size < 2) {
      lastCenterRef.current = null;
      pinchAnchorDistanceRef.current = null;
    }

    // Keep drawing suppressed until every finger lifts so releasing one finger
    // at the end of a pinch never leaves a stray dot.
    if (activeTouchesRef.current.size === 0 && isGesturingRef.current) {
      isGesturingRef.current = false;
      setIsTouchGesturing(false);
    }
  }, []);

  const handleTouchPointerUpCapture = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.pointerType !== 'touch') {
        return;
      }
      releaseTouchPointer(event.pointerId);
    },
    [releaseTouchPointer],
  );

  const handleTouchPointerCancelCapture = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.pointerType !== 'touch') {
        return;
      }
      releaseTouchPointer(event.pointerId);
    },
    [releaseTouchPointer],
  );

  return {
    isTouchGesturing,
    isTouchGestureActive,
    handleTouchPointerDownCapture,
    handleTouchPointerMoveCapture,
    handleTouchPointerUpCapture,
    handleTouchPointerCancelCapture,
  };
}
