/**
 * The desktop sidebar's collapsed state. It lives in a cookie rather than local storage
 * so the server renders the chosen width and the menu does not jump after hydration.
 */
export const SIDEBAR_COOKIE = 'console-sidebar';

const COLLAPSED = 'collapsed';
const EXPANDED = 'expanded';
const MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export function isSidebarCollapsed(value: string | undefined): boolean {
  return value === COLLAPSED;
}

/** Remembers the choice for the next page load; the current page already shows it. */
export function storeSidebarCollapsed(collapsed: boolean): void {
  const value = collapsed ? COLLAPSED : EXPANDED;
  document.cookie = `${SIDEBAR_COOKIE}=${value}; path=/; max-age=${String(MAX_AGE_SECONDS)}; samesite=lax`;
}
