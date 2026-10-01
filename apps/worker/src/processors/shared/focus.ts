import { canonicalCountry, groupCountries } from '@pintell/domain/tenders';
import { type CountryContext, createScopeFilter, type ScopeFilter } from '@pintell/sources';

import type { FeatureFlags } from '../../config/env.js';

/** The focus country group as every processor applies it. */
export interface FocusScope {
  readonly group: string;
  /** Canonical member names; null when FOCUS_COUNTRY_GROUP names no known group. */
  readonly members: readonly string[] | null;
  /** The ingest gate: which countries may be stored at all. */
  readonly gate: ScopeFilter;
  /** Spelling and focus set handed to the listing walkers (ADB, EBRD). */
  readonly countries: CountryContext;
}

/**
 * Resolved once per job from the flags. An unknown group resolves to no
 * members, and the gate then widens to "store everything" and says so
 * (`gate.widened`) rather than rejecting every notice on earth — the silent,
 * total ingestion stop legacy D14 describes.
 */
export function focusScope(features: FeatureFlags): FocusScope {
  const members = groupCountries(features.focusCountryGroup);
  const focusCountries = new Set(members ?? []);
  return {
    group: features.focusCountryGroup,
    members,
    gate: createScopeFilter({
      focusOnly: features.ingestFocusOnly,
      focusCountries,
      canonicalCountry,
    }),
    countries: { canonicalCountry, focusCountries },
  };
}
