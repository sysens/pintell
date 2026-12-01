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
 * Which open notices linking a newly readable document (or a scan that could
 * become one) are read again. Every tender an organization asked to have
 * analysed, in any country: its analysis is then kept current. Under
 * automatic extraction, every focus notice besides (a known group only: an
 * unknown group widens what is stored, never what is spent). No other tender
 * is read with the model.
 */
export interface DocumentReadScope {
  /** Canonical focus countries whose open notices are read; null when none is read for its country. */
  readonly members: readonly string[] | null;
  /** Tenders an organization asked to have analysed are read, whatever their country. */
  readonly requested: boolean;
}

export function documentReadScope(features: FeatureFlags): DocumentReadScope {
  const members = features.extraction ? groupCountries(features.focusCountryGroup) : null;
  return { members, requested: true };
}
