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

/**
 * Which open notices linking a newly readable document are read again. Under
 * automatic extraction, every focus notice (a known group only: an unknown
 * group widens what is stored, never what is spent). Otherwise only tenders
 * an organization asked to have analysed, in any country: their analysis is
 * then kept current, and no other tender is read with the model.
 */
export interface DocumentReadScope {
  /** Canonical focus countries the notice must touch; null for any country. */
  readonly members: readonly string[] | null;
  readonly requestedOnly: boolean;
}

/** Null when nothing is read again (automatic extraction with an unknown group). */
export function documentReadScope(features: FeatureFlags): DocumentReadScope | null {
  if (!features.extraction) {
    return { members: null, requestedOnly: true };
  }
  const members = groupCountries(features.focusCountryGroup);
  return members === null ? null : { members, requestedOnly: false };
}
