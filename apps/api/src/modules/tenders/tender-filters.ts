import { COUNTRY_GROUPS, DEFAULT_COUNTRY_GROUP, groupCountries } from '@pintell/domain/tenders';

/**
 * Filter resolution lives in the domain package so the list, the saved-search
 * preview and the worker's digest can never resolve filters differently.
 */
export { resolveTenderFilters, tenderListSort } from '@pintell/domain/tenders';

/** A focus group and its members (canonical upstream spellings), in declaration order. */
export interface CountryGroupDefinition {
  readonly key: string;
  readonly members: readonly string[];
  /** ISO 3166-1 alpha-2 per member name, for the client's flag strip. */
  readonly iso2: ReadonlyMap<string, string>;
}

export function countryGroupDefinitions(): CountryGroupDefinition[] {
  return Object.entries(COUNTRY_GROUPS).map(([key, members]) => ({
    key,
    members: members.map((member) => member.name),
    iso2: new Map(members.map((member) => [member.name, member.iso2])),
  }));
}

/** The focus region's members, as `focus=true` resolves them. */
export function focusRegion(): readonly string[] {
  return groupCountries(DEFAULT_COUNTRY_GROUP) ?? [];
}
