'use client';

import { useEffect, useRef } from 'react';

function visible(): boolean {
  return document.visibilityState === 'visible';
}

/**
 * Calls `poll` every `intervalMs` while the tab is visible. A hidden tab
 * stops polling (no requests from a background tab, no quota spent on a
 * badge nobody sees); coming back polls at once, then resumes the rhythm.
 */
export function useVisibilityPolling(poll: () => void, intervalMs: number, enabled: boolean): void {
  const latest = useRef(poll);

  useEffect(() => {
    latest.current = poll;
  }, [poll]);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let timer: ReturnType<typeof setInterval> | null = null;
    const stop = (): void => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };
    const start = (): void => {
      stop();
      timer = setInterval(() => {
        latest.current();
      }, intervalMs);
    };
    const onVisibility = (): void => {
      if (visible()) {
        latest.current();
        start();
      } else {
        stop();
      }
    };
    if (visible()) {
      start();
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled, intervalMs]);
}
