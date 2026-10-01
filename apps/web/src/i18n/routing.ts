import { DEFAULT_LOCALE, LOCALES } from '@pintell/i18n';
import { defineRouting } from 'next-intl/routing';

/**
 * Every page lives under `/<locale>` (`uz`, `en`, `ru`); Uzbek is the default.
 * A request without a prefix is redirected to the language remembered in the
 * `NEXT_LOCALE` cookie, then to the best match of `Accept-Language`, then to
 * Uzbek. The middleware also sends `Link: rel=alternate` headers per locale.
 */
export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: 'always',
  localeDetection: true,
  localeCookie: { name: 'NEXT_LOCALE', sameSite: 'lax', maxAge: 60 * 60 * 24 * 365 },
});
