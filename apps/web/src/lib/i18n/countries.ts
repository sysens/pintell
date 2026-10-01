import { CANONICAL_MESSAGES, getMessages, INTL_LOCALE_TAGS, type Locale } from '@pintell/i18n';

/** Upstream country-table entries that are regions or placeholders, not countries. */
const NOT_COUNTRIES = new Set([
  'africa',
  'central_asia',
  'eastern_africa',
  'europe_and_central_asia',
  'south_asia',
  'western_africa',
  'world',
  'monde',
]);

export interface CountryOption {
  /** The English name, as the banks publish it and the API stores it. */
  value: string;
  label: string;
}

/**
 * Countries of the product's vocabulary for a select: stored in English (the
 * API's form), shown and sorted in the interface language, each once even
 * where the banks use two spellings.
 */
export function countryOptions(locale: Locale): CountryOption[] {
  const english: Readonly<Record<string, string>> = CANONICAL_MESSAGES.countries.country;
  const localized: Readonly<Record<string, string>> = getMessages(locale).countries.country;
  const seen = new Set<string>();
  const options: CountryOption[] = [];
  for (const [key, name] of Object.entries(english)) {
    if (NOT_COUNTRIES.has(key) || seen.has(name)) {
      continue;
    }
    seen.add(name);
    options.push({ value: name, label: localized[key] ?? name });
  }
  const collator = new Intl.Collator(INTL_LOCALE_TAGS[locale]);
  return options.sort((left, right) => collator.compare(left.label, right.label));
}
