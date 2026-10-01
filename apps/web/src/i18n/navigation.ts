import { createNavigation } from 'next-intl/navigation';

import { routing } from './routing';

/**
 * Locale-aware wrappers around Next's navigation APIs. Use these instead of
 * `next/link` and `next/navigation`: they add and preserve the `/<locale>` prefix.
 */
export const { Link, redirect, permanentRedirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
