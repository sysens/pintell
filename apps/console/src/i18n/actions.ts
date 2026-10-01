'use server';

import { localeSchema } from '@pintell/contracts';
import { cookies } from 'next/headers';

import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE_SECONDS } from './locale';

/**
 * Stores the interface language. Setting a cookie in a server action re-renders the
 * current route, so the new language applies without a navigation.
 */
export async function setLocale(value: string): Promise<void> {
  const locale = localeSchema.parse(value);
  const store = await cookies();
  store.set(LOCALE_COOKIE, locale, {
    path: '/',
    maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
    sameSite: 'lax',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
  });
}
