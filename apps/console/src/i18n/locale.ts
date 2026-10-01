import { DEFAULT_LOCALE, isLocale, type Locale } from '@pintell/i18n';

/** The console has no locale in its URLs; the choice lives in this cookie (uz by default). */
export const LOCALE_COOKIE = 'NEXT_LOCALE';

/** One year, so the choice survives until the operator changes it. */
export const LOCALE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export function resolveLocale(value: string | undefined): Locale {
  return value !== undefined && isLocale(value) ? value : DEFAULT_LOCALE;
}
