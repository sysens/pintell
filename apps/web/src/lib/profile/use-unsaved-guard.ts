'use client';

import type { Locale } from '@pintell/i18n';
import { useEffect, useState } from 'react';

import { splitLocale } from '@/i18n/locale-path';

/** An internal navigation the guard stopped, waiting for the vendor's decision. */
export interface BlockedNavigation {
  /** Locale-free address, for the locale-aware router. */
  href: string;
  locale: Locale | null;
}

/**
 * Keeps unsaved profile edits from being lost: the browser's own prompt on
 * reload or close, and — for in-app links, which Next navigates without
 * unloading — the click is held and handed back for a confirmation dialog.
 */
export function useUnsavedGuard(dirty: boolean): {
  blocked: BlockedNavigation | null;
  release: () => void;
} {
  const [blocked, setBlocked] = useState<BlockedNavigation | null>(null);

  useEffect(() => {
    if (!dirty) {
      return;
    }
    const onBeforeUnload = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
    };
    const onClick = (event: MouseEvent): void => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (
        !(target instanceof HTMLAnchorElement) ||
        target.target === '_blank' ||
        target.hasAttribute('download')
      ) {
        return;
      }
      const url = new URL(target.href, window.location.href);
      const samePage =
        url.pathname === window.location.pathname && url.search === window.location.search;
      if (url.origin !== window.location.origin || samePage) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const { locale, path } = splitLocale(url.pathname);
      setBlocked({ href: `${path}${url.search}${url.hash}`, locale });
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty]);

  return {
    blocked,
    release: () => {
      setBlocked(null);
    },
  };
}
