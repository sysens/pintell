'use client';

import type { ReactNode } from 'react';
import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('scroll', onChange, { passive: true });
  return () => {
    window.removeEventListener('scroll', onChange);
  };
}

function isScrolled(): boolean {
  return window.scrollY > 4;
}

function isScrolledOnServer(): boolean {
  return false;
}

/**
 * The sticky header element. Once the page scrolls it gains a soft shadow so
 * it separates from the content passing beneath — a solid surface, not glass.
 */
export function HeaderShell({ children }: { children: ReactNode }) {
  const scrolled = useSyncExternalStore(subscribe, isScrolled, isScrolledOnServer);
  return (
    <header
      data-scrolled={scrolled}
      className="bg-background data-[scrolled=true]:shadow-card sticky top-0 z-40 border-b transition-shadow duration-150 ease-out print:static print:hidden"
    >
      {children}
    </header>
  );
}
