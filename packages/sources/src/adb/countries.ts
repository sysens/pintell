import { escapeRegExp } from '../shared/text.js';
import type { CountryContext } from '../types.js';
import type { CsrnAgency } from './detail-parser.js';

/**
 * ADB's three-letter country codes as its titles carry them (`"SC 125138
 * PHI: …"`, `"… Consultant (TAJ)"`), mapped to the World Bank's spelling —
 * the one every country filter and the focus group match on. `REG`
 * (regional) is left out on purpose: it names no country.
 */
export const ADB_COUNTRY_CODES: Readonly<Record<string, string>> = {
  AFG: 'Afghanistan',
  ARM: 'Armenia',
  AZE: 'Azerbaijan',
  BAN: 'Bangladesh',
  BHU: 'Bhutan',
  CAM: 'Cambodia',
  COO: 'Cook Islands',
  FIJ: 'Fiji',
  FSM: 'Micronesia, Federated States of',
  GEO: 'Georgia',
  IND: 'India',
  INO: 'Indonesia',
  KAZ: 'Kazakhstan',
  KGZ: 'Kyrgyz Republic',
  KIR: 'Kiribati',
  LAO: "Lao People's Democratic Republic",
  MAL: 'Malaysia',
  MLD: 'Maldives',
  MON: 'Mongolia',
  MYA: 'Myanmar',
  NAU: 'Nauru',
  NEP: 'Nepal',
  NIU: 'Niue',
  PAK: 'Pakistan',
  PAL: 'Palau',
  PHI: 'Philippines',
  PNG: 'Papua New Guinea',
  PRC: 'China',
  RMI: 'Marshall Islands',
  SAM: 'Samoa',
  SOL: 'Solomon Islands',
  SRI: 'Sri Lanka',
  TAJ: 'Tajikistan',
  THA: 'Thailand',
  TIM: 'Timor-Leste',
  TKM: 'Turkmenistan',
  TON: 'Tonga',
  TUR: 'Turkiye',
  TUV: 'Tuvalu',
  UZB: 'Uzbekistan',
  VAN: 'Vanuatu',
  VIE: 'Viet Nam',
};

/** What the country filter files a multi-country TA under besides its members. Never a column value. */
export const REGIONAL = 'Regional';

/**
 * A code in the positions a title uses for one: `"PHI:"` after the TA, loan or
 * contract number, or `"(TAJ)"` naming where a regional TA's consultant works.
 * Bare three-letter words are not read — `ADB/GEF` and `SEC` are acronyms.
 */
const TITLE_CODE = /\b([A-Z]{3}):|\(([A-Z]{3})\)/gu;

const COUNTRY_NAME_PATTERNS = Object.values(ADB_COUNTRY_CODES).map(
  (name) => [name, new RegExp(`\\b${escapeRegExp(name)}\\b`, 'u')] as const,
);

/**
 * The one country to file a notice under, out of those it names. A regional
 * assignment has no honest single answer but has a useful one: the country
 * column is what a country filter matches, so an assignment covering a focus
 * country is filed under it rather than under whichever member ADB listed
 * first. Otherwise the first stands; the full list is kept alongside.
 */
export function pickCountry(listed: readonly string[], context: CountryContext): string {
  const countries = listed
    .filter((name) => name.trim() !== '')
    .map((name) => context.canonicalCountry(name));
  if (countries.length > 1 && context.focusCountries.size > 0) {
    const focus = countries.find((country) => context.focusCountries.has(country));
    if (focus !== undefined) {
      return focus;
    }
  }
  return countries[0] ?? '';
}

/**
 * Every member country ADB's own filter lists, canonically spelled, `Regional`
 * dropped, duplicates removed. `Regional` alone therefore yields no country,
 * which is recorded as none rather than guessed at.
 */
export function countriesFromAssignments(
  listed: readonly string[],
  context: CountryContext,
): string[] {
  const members = listed
    .filter((name) => name.trim() !== '' && name !== REGIONAL)
    .map((name) => context.canonicalCountry(name));
  return [...new Set(members)];
}

/** Where a notice is filed: the country it is shown under and every country it names. */
export interface Placement {
  readonly country: string;
  readonly countries: readonly string[];
}

/** The country and full country list for a notice ADB's filter placed. */
export function placeFromAssignments(
  listed: readonly string[],
  context: CountryContext,
): Placement {
  return {
    country: pickCountry(
      listed.filter((name) => name !== REGIONAL),
      context,
    ),
    countries: countriesFromAssignments(listed, context),
  };
}

/**
 * The country a notice is filed under when the filter could not be read, from
 * the most direct statement the page makes.
 *
 * The profile's "Country of assignment" wins when filled in — which it is not
 * for most notices (187 of 212 on 2026-09-13, every one of them outside every
 * country filter until the page's other statements of place were read). Then:
 *
 * 1. a country code in the title (`"SC 125138 PHI:"`, `"… (TAJ)"`);
 * 2. the executing agency's country, then any other agency's, skipping `Regional`;
 * 3. exactly one member country named in the title ("… within Papua New Guinea").
 *    Two or more is a regional study, not an assignment.
 *
 * What remains is genuinely regional and stays blank: filing it under one member
 * would put it in front of that country's readers for work that is not there.
 */
export function resolveCountry(
  title: string,
  assignment: readonly string[],
  agencies: readonly CsrnAgency[],
  context: CountryContext,
): string {
  const stated = pickCountry(assignment, context);
  if (stated !== '') {
    return stated;
  }
  for (const found of title.matchAll(TITLE_CODE)) {
    const named = ADB_COUNTRY_CODES[found[1] ?? found[2] ?? ''];
    if (named !== undefined) {
      return named;
    }
  }
  const byExecutingFirst = [...agencies].sort(
    (left, right) => Number(!isExecuting(left)) - Number(!isExecuting(right)),
  );
  const agencyCountries = byExecutingFirst
    .map((agency) => agency.country.trim())
    .filter((country) => country !== '' && country.toLowerCase() !== 'regional');
  if (agencyCountries.length > 0) {
    return pickCountry(agencyCountries, context);
  }
  const mentioned = COUNTRY_NAME_PATTERNS.filter(([, pattern]) => pattern.test(title));
  return mentioned.length === 1 && mentioned[0] !== undefined ? mentioned[0][0] : '';
}

export function isExecuting(agency: CsrnAgency): boolean {
  return agency.role.toLowerCase().includes('executing');
}
