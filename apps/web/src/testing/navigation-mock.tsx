import type { ComponentProps } from 'react';
import { vi } from 'vitest';

/**
 * Stand-in for `@/i18n/navigation` in component tests (the real one needs a
 * mounted Next.js router). Links render as plain anchors; router calls are spies.
 */
export const routerPush = vi.fn<(href: string, options?: { scroll?: boolean }) => void>();

export function Link({
  href,
  scroll,
  ...props
}: Omit<ComponentProps<'a'>, 'href'> & { href: string; scroll?: boolean }) {
  // Exposed so tests can check that filter links keep the scroll position.
  return <a href={href} data-scroll={scroll === false ? 'kept' : undefined} {...props} />;
}

export function useRouter() {
  return {
    push: routerPush,
    replace: routerPush,
    refresh: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
  };
}

export function usePathname(): string {
  return '/tenders';
}
