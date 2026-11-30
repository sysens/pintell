import { type FilterMatch, REGIONAL_COUNTRY } from '@pintell/contracts';
import { arrayOverlaps, type SQL, sql } from 'drizzle-orm';

import { notices } from '../schema/tenders.js';

/**
 * Any selected country, or with `all` each of them — every one tested on both
 * columns, since the primary country is not always among the listed ones.
 * `canonical` is parallel to `typed` (`resolveTenderFilters` maps one to one).
 */
export function countryCondition(
  typed: readonly string[],
  canonical: readonly string[],
  match: FilterMatch | undefined,
): SQL {
  if (match === 'all' && typed.length > 1) {
    const each = typed.map((country, index) =>
      countryCondition([country], [canonical[index] ?? country], 'any'),
    );
    return sql`(${sql.join(each, sql` and `)})`;
  }
  const regional = typed.some(isRegional);
  const upper = typed
    .filter((country) => !isRegional(country))
    .map((country) => country.trim().toUpperCase());
  const spelled = [...new Set(canonical.filter((country) => !isRegional(country)))];
  const named =
    upper.length === 0
      ? undefined
      : sql`upper(${notices.country}) in ${upper} or ${arrayOverlaps(notices.countries, spelled)}`;
  const parts = [named, regional ? sql`${notices.regionLabel} is not null` : undefined].filter(
    (part): part is SQL => part !== undefined,
  );
  return sql`(${sql.join(parts, sql` or `)})`;
}

/** The "Regional" value: notices the funder files under a region (`region_label`), not a country. */
function isRegional(country: string): boolean {
  return country.trim().toUpperCase() === REGIONAL_COUNTRY.toUpperCase();
}

export function groupCondition(members: readonly string[] | null): SQL {
  return members === null || members.length === 0
    ? sql`false`
    : arrayOverlaps(notices.countries, [...members]);
}
