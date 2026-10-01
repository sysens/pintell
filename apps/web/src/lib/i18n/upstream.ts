import { getMessages, upstreamValueKey, type Locale } from '@pintell/i18n';

type UpstreamGroup =
  | 'country'
  | 'region'
  | 'noticeType'
  | 'procurementMethod'
  | 'status'
  | 'documentType'
  | 'documentLanguage';

/**
 * Display name of a value the banks publish in English (country, notice
 * type, method…): the translation when the vocabulary lists it, otherwise the
 * value exactly as published. Server-side only: it reads the full catalogue.
 */
export function upstreamLabel(locale: Locale, group: UpstreamGroup, raw: string): string {
  const table: Readonly<Record<string, string>> = getMessages(locale).countries[group];
  return table[upstreamValueKey(raw)] ?? raw;
}

/** Several countries as one line: translated names joined by commas. */
export function countryList(locale: Locale, countries: readonly string[]): string {
  return countries.map((country) => upstreamLabel(locale, 'country', country)).join(', ');
}
