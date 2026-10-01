import type { Locale } from '@pintell/i18n';
import { notFound } from 'next/navigation';
import { hasLocale } from 'next-intl';

import { routing } from './routing';

/**
 * The `[locale]` segment of a page or layout, validated. Unknown values end in
 * the not-found page. (next-intl reads the locale itself through
 * `next/root-params`, see `./request.ts`.)
 */
export async function resolveLocale(params: Promise<{ locale: string }>): Promise<Locale> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  return locale;
}
