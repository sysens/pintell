import type { TenderFacets } from '@pintell/contracts';

/** One country of the focus region with its open-tender count. */
export interface FocusCountryCount {
  value: string;
  iso2: string | null;
  count: number;
}

const DAY_MS = 86_400_000;

/**
 * Whole calendar days from `isoDate` to `today` (both `YYYY-MM-DD`), never
 * negative: a bank a time zone ahead may already date a notice tomorrow.
 * Null for a malformed date.
 */
export function daysSince(isoDate: string, today: string): number | null {
  const from = Date.parse(`${isoDate}T00:00:00Z`);
  const to = Date.parse(`${today}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) {
    return null;
  }
  return Math.max(0, Math.round((to - from) / DAY_MS));
}

/** The focus region's member countries, most open tenders first, ties by name. */
export function focusCountries(facets: TenderFacets | null): FocusCountryCount[] {
  const members = facets?.countryGroups.flatMap((group) => group.countries) ?? [];
  const seen = new Map<string, FocusCountryCount>();
  for (const member of members) {
    if (!seen.has(member.value)) {
      seen.set(member.value, { value: member.value, iso2: member.iso2, count: member.count });
    }
  }
  return [...seen.values()].sort(
    (a, b) => b.count - a.count || a.value.localeCompare(b.value, 'en'),
  );
}
