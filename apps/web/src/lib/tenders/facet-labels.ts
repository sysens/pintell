import { getMessages, type Locale } from '@pintell/i18n';

import { upstreamLabel } from '@/lib/i18n/upstream';

import type { FacetKey } from './facets';

/** Display text for a facet value; `upstream` is the name the API sent with it, if any. */
export type FacetLabeler = (value: string, upstream: string | null) => string;

function lookup(table: Readonly<Record<string, string>>): FacetLabeler {
  return (value) => table[value] ?? value;
}

/**
 * How each facet's values read in one language: enum labels from the i18n
 * package, upstream vocabularies (countries, notice types, methods) through
 * their translation table, falling back to the published text. Server only.
 */
export function facetLabelers(locale: Locale): Readonly<Record<FacetKey, FacetLabeler>> {
  const { enums, countries } = getMessages(locale);
  return {
    stage: lookup(enums.stage),
    source: lookup(enums.sourceShort),
    countryGroup: lookup(countries.region),
    country: (value) => upstreamLabel(locale, 'country', value),
    sector: lookup(enums.sector),
    category: lookup(enums.category),
    subcategory: lookup(enums.subcategory),
    audience: lookup(enums.audience),
    noticeType: (value, upstream) => upstreamLabel(locale, 'noticeType', upstream ?? value),
    procurementMethod: (value, upstream) =>
      upstream === null ? value : upstreamLabel(locale, 'procurementMethod', upstream),
  };
}
