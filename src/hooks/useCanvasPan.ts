import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';

interface PanSession {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startScrollLeft: number;
  startScrollTop: number;
}

export interface UseCanvasPanResult {
  isSpacePressed: boolean;
  isPanning: boolean;
  handleViewportPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  handleViewportPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
  handleViewportPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
  handleViewportPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => void;
}

function isEditableElement(element: EventTarget | null): boolean {
  if (!(element instanceof HTMLElement)) {
    return false;
  }
  const tagName = element.tagName.toLowerCase();
  return (
    tagName === 'input' ||
    tagName === 'textarea' ||
    tagName === 'select' ||
    element.isContentEditable
  );
}

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    isEditableElement(target) ||
    (typeof document !== 'undefined' && isEditableElement(document.activeElement))
  );
}

/**
 * Enables smooth scroll-based canvas panning via `Space + Left-Drag` or
 * Middle-Mouse-Button Drag inside any scrollable canvas viewport.
 */
export function useCanvasPan(
  viewportRef: RefObject<HTMLDivElement | null>,
): UseCanvasPanResult {
  const [isSpacePressed, setIsSpacePressed] = useState<boolean>(false);
  const [isPanning, setIsPanning] = useState<boolean>(false);

  const spacePressedRef = useRef<boolean>(false);
  const panSessionRef = useRef<PanSession | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.code !== 'Space' && event.key !== ' ') {
        return;
      }
      if (isEditableTarget(event.target)) {
        return;
      }
      // Prevent page/viewport jump on Spacebar while panning is available.
      event.preventDefault();
      if (!spacePressedRef.current) {
        spacePressedRef.current = true;
        setIsSpacePressed(true);
      }
    };

    const handleKeyUp = (event: KeyboardEvent): void => {
      if (event.code !== 'Space' && event.key !== ' ') {
        return;
      }
      if (spacePressedRef.current) {
        spacePressedRef.current = false;
        setIsSpacePressed(false);
      }
    };

    const handleWindowBlur = (): void => {
      if (spacePressedRef.current) {
        spacePressedRef.current = false;
        setIsSpacePressed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, []);

  const endPanSession = useCallback(
    (pointerId: number) => {
      const session = panSessionRef.current;
      if (!session || session.pointerId !== pointerId) {
        return;
      }
      const viewport = viewportRef.current;
      if (viewport && viewport.hasPointerCapture(pointerId)) {
        viewport.releasePointerCapture(pointerId);
      }
      panSessionRef.current = null;
      setIsPanning(false);
    },
    [viewportRef],
  );

  const handleViewportPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const viewport = viewportRef.current;
      if (!viewport) {
        return;
      }

      const isMiddleButton = event.button === 1;
      const isSpaceLeftButton = event.button === 0 && spacePressedRef.current;
      if (!isMiddleButton && !isSpaceLeftButton) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      viewport.setPointerCapture(event.pointerId);
      panSessionRef.current = {
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startScrollLeft: viewport.scrollLeft,
        startScrollTop: viewport.scrollTop,
      };
      setIsPanning(true);
    },
    [viewportRef],
  );

  const handleViewportPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const session = panSessionRef.current;
      const viewport = viewportRef.current;
      if (!session || !viewport || session.pointerId !== event.pointerId) {
        return;
      }

      event.preventDefault();
      const deltaX = event.clientX - session.startClientX;
      const deltaY = event.clientY - session.startClientY;
      viewport.scrollLeft = session.startScrollLeft - deltaX;
      viewport.scrollTop = session.startScrollTop - deltaY;
    },
    [viewportRef],
  );

  const handleViewportPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      endPanSession(event.pointerId);
    },
    [endPanSession],
  );

  const handleViewportPointerCancel = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      endPanSession(event.pointerId);
    },
    [endPanSession],
  );

  return {
    isSpacePressed,
    isPanning,
    handleViewportPointerDown,
    handleViewportPointerMove,
    handleViewportPointerUp,
    handleViewportPointerCancel,
  };
}
