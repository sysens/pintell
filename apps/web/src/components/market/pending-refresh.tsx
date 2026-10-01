'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Seconds between re-renders while the API mirrors a project; stops after a few minutes. */
const INTERVAL_MS = 5000;
const MAX_ATTEMPTS = 36;

/**
 * Re-renders the page on the server every few seconds, so a project that was
 * queued for mirroring appears without the reader reloading.
 */
export function PendingRefresh({ message }: { message: string }) {
  const router = useRouter();
  useEffect(() => {
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      if (attempts > MAX_ATTEMPTS) {
        clearInterval(timer);
        return;
      }
      router.refresh();
    }, INTERVAL_MS);
    return () => {
      clearInterval(timer);
    };
  }, [router]);
  return (
    <p role="status" className="text-muted-foreground text-sm">
      {message}
    </p>
  );
}
