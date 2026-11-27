/**
 * Whether the site is closed to visitors without a session (`SITE_CLOSED=true`).
 *
 * Read from the container environment on every call, by the proxy and by the
 * pages alike, and never a `NEXT_PUBLIC_*` value inlined at build time: the
 * site closes and opens again by changing one variable and restarting the
 * container, with the same image. Unset means open.
 */
export function siteClosed(): boolean {
  const value = process.env.SITE_CLOSED?.trim().toLowerCase();
  return value === 'true' || value === '1';
}
