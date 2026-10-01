/**
 * Country groups that bound what the product stores and shows.
 *
 * The first stage targets the CIS plus Afghanistan. The group is a business
 * decision, not upstream data, so it is defined here — and the sync, the prune
 * job, the API filters and the UI must all apply it identically.
 *
 * Names are the World Bank's `project_ctry_name` spellings, which is what both
 * the upstream query parameter and the stored column carry.
 */

export interface GroupCountry {
  /** The matching key: the World Bank's own spelling. */
  readonly name: string;
  /** ISO 3166-1 alpha-2, for the UI to render a flag from. */
  readonly iso2: string;
}

export const CIS_PLUS_COUNTRIES: readonly GroupCountry[] = [
  { name: 'Armenia', iso2: 'AM' },
  { name: 'Azerbaijan', iso2: 'AZ' },
  { name: 'Belarus', iso2: 'BY' },
  { name: 'Kazakhstan', iso2: 'KZ' },
  // Upstream spells Kyrgyzstan "Kyrgyz Republic".
  { name: 'Kyrgyz Republic', iso2: 'KG' },
  // Winding down participation, but still formally on record.
  { name: 'Moldova', iso2: 'MD' },
  // Upstream spells Russia "Russian Federation".
  { name: 'Russian Federation', iso2: 'RU' },
  { name: 'Tajikistan', iso2: 'TJ' },
  { name: 'Uzbekistan', iso2: 'UZ' },
  // Not a CIS member; included by product decision.
  { name: 'Afghanistan', iso2: 'AF' },
];

export const COUNTRY_GROUPS: Readonly<Record<string, readonly GroupCountry[]>> = {
  cis_plus: CIS_PLUS_COUNTRIES,
};

export const DEFAULT_COUNTRY_GROUP = 'cis_plus';

/** Alternative spellings seen upstream, keyed lowercase, mapped to the canonical name. */
const COUNTRY_ALIASES: Readonly<Record<string, string>> = {
  kyrgyzstan: 'Kyrgyz Republic',
  russia: 'Russian Federation',
  'republic of moldova': 'Moldova',
  // ADB's spelling; the World Bank's is unaccented.
  türkiye: 'Turkiye',
  // AIIB's spellings of names the World Bank writes out in full.
  'republic of india': 'India',
  'lao pdr': "Lao People's Democratic Republic",
};

/** Resolves an alternative spelling to the canonical upstream name. */
export function canonicalCountry(name: string): string {
  const cleaned = name.replace(/\s+/g, ' ').trim();
  return COUNTRY_ALIASES[cleaned.toLowerCase()] ?? cleaned;
}

/**
 * Canonical country names in a group, or null when the group is unknown. Null
 * is not an empty list on purpose: the two callers must treat it differently
 * (see `isInGroup` and `ingestScope`).
 */
export function groupCountries(group: string): readonly string[] | null {
  const members = COUNTRY_GROUPS[group.trim().toLowerCase()];
  return members === undefined ? null : members.map((country) => country.name);
}

/**
 * Filter semantics: is this country in the group? An unknown group contains
 * nothing — a `?country_group=atlantis` filter must return an empty list, not
 * the whole archive.
 */
export function isInGroup(country: string, group: string = DEFAULT_COUNTRY_GROUP): boolean {
  return groupCountries(group)?.includes(canonicalCountry(country)) ?? false;
}

/** Whether any of a multi-country notice's countries (ADB files some under several) is in the group. */
export function anyInGroup(
  countries: readonly string[],
  group: string = DEFAULT_COUNTRY_GROUP,
): boolean {
  return countries.some((country) => isInGroup(country, group));
}

/**
 * The storage gate: may a notice filed under these countries be kept at all?
 *
 * An unknown group name means "no restriction", the opposite of the filter
 * semantics above. A typo in the configured group resolves to nothing, and a
 * naive membership test would then reject every notice on earth — a silent,
 * total ingestion stop that looks like an upstream outage (legacy D14). The
 * caller logs `unknownGroup` so the widening is visible, and the prune job must
 * refuse to run on it rather than delete everything.
 */
export type IngestScope =
  | { readonly restricted: false; readonly unknownGroup: string | null }
  | {
      readonly restricted: true;
      readonly group: string;
      readonly allows: (countries: readonly string[]) => boolean;
    };

export function ingestScope(group: string | null): IngestScope {
  if (group === null || group.trim() === '') {
    return { restricted: false, unknownGroup: null };
  }
  const members = groupCountries(group);
  if (members === null) {
    return { restricted: false, unknownGroup: group };
  }
  const allowed = new Set(members);
  return {
    restricted: true,
    group,
    allows: (countries) => countries.some((country) => allowed.has(canonicalCountry(country))),
  };
}

/**
 * The single country a notice is shown and filtered under when the publisher
 * names several. A regional assignment covering Uzbekistan should be findable
 * under Uzbekistan rather than under whichever member state ADB listed first:
 * the first in-group country wins, otherwise the first listed. `Regional` is
 * the listing's facet for multi-country work and never a country.
 */
export function primaryCountry(
  listed: readonly string[],
  group: string | null = DEFAULT_COUNTRY_GROUP,
): string | null {
  const countries = listed
    .map((name) => name.trim())
    .filter((name) => name !== '' && name.toLowerCase() !== 'regional')
    .map(canonicalCountry);
  const members = group === null ? null : groupCountries(group);
  const inGroup =
    members === null ? undefined : countries.find((country) => members.includes(country));
  return inGroup ?? countries[0] ?? null;
}
