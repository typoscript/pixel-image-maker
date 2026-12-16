import { useCallback, useEffect, useRef, useState } from 'react';

export interface StatusNotice {
  kind: 'info' | 'error';
  text: string;
}

export interface UseStatusNoticeResult {
  notice: StatusNotice | null;
  showNotice: (kind: 'info' | 'error', text: string) => void;
  clearNotice: () => void;
}

const INFO_NOTICE_DURATION_MS = 3000;
const ERROR_NOTICE_DURATION_MS = 5000;

/**
 * Manages transient status-bar info/error notices with automatic timeout dismissal
 * and cleanup on unmount.
 */
export function useStatusNotice(): UseStatusNoticeResult {
  const [notice, setNotice] = useState<StatusNotice | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clearNotice = useCallback(() => {
    clearTimer();
    setNotice(null);
  }, [clearTimer]);

  const showNotice = useCallback(
    (kind: 'info' | 'error', text: string) => {
      setNotice({ kind, text });
      clearTimer();
      timerRef.current = window.setTimeout(
        () => {
          setNotice(null);
          timerRef.current = null;
        },
        kind === 'error' ? ERROR_NOTICE_DURATION_MS : INFO_NOTICE_DURATION_MS,
      );
    },
    [clearTimer],
  );

  useEffect(() => clearTimer, [clearTimer]);

  return {
    notice,
    showNotice,
    clearNotice,
  };
}
