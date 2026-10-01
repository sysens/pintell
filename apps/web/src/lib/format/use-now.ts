'use client';

import { useSyncExternalStore } from 'react';

const MINUTE_MS = 60_000;

function subscribe(onChange: () => void): () => void {
  const timer = setInterval(onChange, MINUTE_MS);
  return () => {
    clearInterval(timer);
  };
}

/** Rounded to the minute, so the snapshot is stable between ticks. */
function snapshot(): number {
  return Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
}

/** Server render and hydration have no clock of the viewer's: relative times read "just now" until mounted. */
function serverSnapshot(): number {
  return 0;
}

/** The current time for relative labels ("5 minutes ago"), refreshed every minute; 0 before hydration. */
export function useNow(): number {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
