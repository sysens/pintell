'use client';

import { useEffect } from 'react';

import { useRouter } from '@/i18n/navigation';

/** How often a search that is still being read is asked for again. */
const REFRESH_MS = 4000;

/**
 * Re-renders the page while a search is not settled. The page is a Server
 * Component that reads the search on every render; once it is ready or failed
 * the page stops rendering this, and the refreshing stops with it. Nothing is
 * asked for while the tab is hidden.
 */
export function SearchRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        router.refresh();
      }
    }, REFRESH_MS);
    return () => {
      clearInterval(timer);
    };
  }, [router]);
  return null;
}
