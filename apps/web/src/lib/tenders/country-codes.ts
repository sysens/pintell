import { upstreamValueKey } from '@pintell/i18n';

import ISO2_TABLE from './country-iso2.json';

/**
 * ISO 3166-1 alpha-2 codes of the countries the banks publish, keyed like the
 * `countries.country` catalogue (`upstreamValueKey` of the upstream spelling).
 *
 * `country-iso2.json` covers every economy in the World Bank's country list
 * (its own spellings: "Egypt, Arab Republic of", "Congo, Republic of", "West
 * Bank and Gaza") plus the variants the other feeds use ("Viet Nam", "Türkiye",
 * French ones such as "Sénégal", "Tchad", "RDC"). Since the change feed brings
 * every country, not only the focus group, the table must hold them all; a
 * name it lacks draws a globe. Regional buckets ("Central Asia", "Western
 * Balkans", "World") have no code on purpose.
 */
const ISO2: Readonly<Record<string, string>> = ISO2_TABLE;

/** The ISO code of an upstream country name, or null for a region or an unlisted spelling. */
export function countryIso2(country: string): string | null {
  return ISO2[upstreamValueKey(country)] ?? null;
}
