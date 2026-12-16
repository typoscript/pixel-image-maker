import { useCallback, useEffect, useRef, useState } from 'react';

export type TransientCopyStatus = 'idle' | 'copied' | 'failed';

export interface UseTransientCopyResult {
  status: TransientCopyStatus;
  copyText: (text: string) => Promise<void>;
  reset: () => void;
}

/**
 * Copies text to the browser clipboard and exposes a transient `'copied'`/`'failed'`
 * feedback state that automatically resets to `'idle'` after `resetDelayMs`.
 */
export function useTransientCopy(
  resetDelayMs: number = 2000,
): UseTransientCopyResult {
  const timerRef = useRef<number | null>(null);
  const [status, setStatus] = useState<TransientCopyStatus>('idle');

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    clearTimer();
    setStatus('idle');
  }, [clearTimer]);

  useEffect(() => clearTimer, [clearTimer]);

  const copyText = useCallback(
    async (text: string): Promise<void> => {
      clearTimer();
      try {
        await navigator.clipboard.writeText(text);
        setStatus('copied');
        timerRef.current = window.setTimeout(() => {
          setStatus('idle');
          timerRef.current = null;
        }, resetDelayMs);
      } catch {
        setStatus('failed');
      }
    },
    [clearTimer, resetDelayMs],
  );

  return { status, copyText, reset };
}
