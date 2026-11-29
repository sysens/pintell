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
 * The sticky header element: black in either theme (the `dark` class scopes the
 * dark tokens, so its controls and Clerk's widgets turn light), joining the
 * black hero and footer of the public site. Once the page scrolls it gains a
 * shadow so it separates from the content passing beneath — a solid surface,
 * not glass. Menus and sheets open in portals, outside the scope, in the page's
 * own theme.
 */
export function HeaderShell({ children }: { children: ReactNode }) {
  const scrolled = useSyncExternalStore(subscribe, isScrolled, isScrolledOnServer);
  return (
    <header
      data-scrolled={scrolled}
      className="dark text-foreground data-[scrolled=true]:shadow-card sticky top-0 z-40 border-b border-white/10 bg-black transition-shadow duration-150 ease-out print:static print:hidden"
    >
      {children}
    </header>
  );
}
