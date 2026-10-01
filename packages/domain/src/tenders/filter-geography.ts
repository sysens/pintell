import type { TenderFilters } from '@pintell/contracts';

import { canonicalCountry, DEFAULT_COUNTRY_GROUP, groupCountries } from './regions.js';
import { withTenderView } from './views.js';

/**
 * The contract's tender filters with their view applied (`withTenderView`) and
 * their geography resolved for the shared SQL builder in @pintell/db
 * (`TenderFilterInput`), which may not depend on this package. Structurally
 * identical to that input, so the API list, the API saved-search preview and
 * the worker's digest all resolve filters the same way — an alert matches
 * exactly what the list shows.
 */
export type ResolvedTenderFilters = Omit<TenderFilters, 'countryGroup' | 'view'> & {
  /** `country` values in upstream spelling, matched against the `countries` array. */
  readonly canonicalCountries: string[] | undefined;
  /**
   * Members of the requested focus group; `null` for an unknown group, which
   * matches nothing rather than the whole archive; `undefined` for no group.
   */
  readonly countryGroupMembers: readonly string[] | null | undefined;
  /**
   * The focus region's members when `focus` is set: the feed is bound to the
   * product's region (`DEFAULT_COUNTRY_GROUP`), never to a group the caller
   * picks, so the switch means the same thing on every page and in every alert.
   */
  readonly focusCountries: readonly string[] | null | undefined;
};

export function resolveTenderFilters(filters: TenderFilters): ResolvedTenderFilters {
  const { countryGroup, ...rest } = withTenderView(filters);
  return {
    ...rest,
    canonicalCountries: filters.country?.map(canonicalCountry),
    countryGroupMembers: countryGroup === undefined ? undefined : groupCountries(countryGroup),
    focusCountries: filters.focus === undefined ? undefined : groupCountries(DEFAULT_COUNTRY_GROUP),
  };
}
