import { LOCALES, type Locale } from '@pintell/contracts';

export { DEFAULT_LOCALE, type Locale, LOCALES } from '@pintell/contracts';

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

/** Each language named in itself, for the language switcher. */
export const LOCALE_NATIVE_NAMES: Readonly<Record<Locale, string>> = {
  uz: 'Oʻzbekcha',
  en: 'English',
  ru: 'Русский',
};

/**
 * BCP 47 tags for `Intl`, most specific first. The English fallback keeps
 * dates and numbers rendering on a runtime without Uzbek or Russian data.
 */
export const INTL_LOCALE_TAGS: Readonly<Record<Locale, readonly string[]>> = {
  uz: ['uz-Latn-UZ', 'uz', 'en-GB'],
  en: ['en-GB'],
  ru: ['ru-RU', 'ru', 'en-GB'],
};

/**
 * Uzbek month names. Not a preference but a necessity: browsers' bundled ICU
 * has no month names for `uz` and `Intl.DateTimeFormat('uz', { month: 'short' })`
 * renders 30 July 2026 as "2026 M07 30". Russian and English come out of
 * `Intl` correctly.
 */
export const UZ_MONTHS = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
] as const;

export const UZ_SHORT_MONTHS = [
  'yan',
  'fev',
  'mar',
  'apr',
  'may',
  'iyn',
  'iyl',
  'avg',
  'sen',
  'okt',
  'noy',
  'dek',
] as const;

/** Uzbek month name for a 0-based month index (as `Date#getUTCMonth` returns). */
export function uzMonthName(monthIndex: number, width: 'long' | 'short' = 'long'): string {
  const names = width === 'long' ? UZ_MONTHS : UZ_SHORT_MONTHS;
  const name = names[monthIndex];
  if (name === undefined) {
    throw new RangeError(`Month index must be 0–11, got ${monthIndex}.`);
  }
  return name;
}
