import type { SourceNotice } from '../types.js';

/** Whether a country may be stored at all under the ingest gate. */
export interface ScopeFilter {
  /** False when every country is accepted (gate off, or widened because the group was empty). */
  readonly restricted: boolean;
  /** True when focus-only ingestion was asked for but no focus countries were given. */
  readonly widened: boolean;
  readonly accepts: (country: string) => boolean;
}

export interface ScopeOptions {
  /** Store only the focus countries (legacy `INGEST_FOCUS_ONLY`). */
  readonly focusOnly: boolean;
  /** Canonical names of the focus countries. */
  readonly focusCountries: ReadonlySet<string>;
  readonly canonicalCountry: (name: string) => string;
}

/**
 * The ingest gate: with focus-only ingestion on, a notice from any other
 * country is declined before it is written. It must sit at write time — the
 * incremental sync and the unfiltered backfill walk both read the global feed,
 * so anything pruned afterwards simply comes back on the next cycle.
 *
 * An empty focus set would reject every notice on earth — a silent, total
 * ingestion stop that looks exactly like an upstream outage. So it widens to
 * "no restriction" instead, and says so through `widened`, which the run
 * record carries as `scopeWidened`.
 */
export function createScopeFilter(options: ScopeOptions): ScopeFilter {
  if (!options.focusOnly) {
    return { restricted: false, widened: false, accepts: () => true };
  }
  if (options.focusCountries.size === 0) {
    return { restricted: false, widened: true, accepts: () => true };
  }
  const allowed = options.focusCountries;
  return {
    restricted: true,
    widened: false,
    accepts: (country) => allowed.has(options.canonicalCountry(country)),
  };
}

/** Splits notices by the gate. A notice is in scope when any of its countries is. */
export function splitByScope(
  notices: readonly SourceNotice[],
  scope: ScopeFilter,
): { readonly inScope: SourceNotice[]; readonly outOfScope: number } {
  if (!scope.restricted) {
    return { inScope: [...notices], outOfScope: 0 };
  }
  const inScope = notices.filter((notice) => {
    const countries = notice.countries.length > 0 ? notice.countries : [notice.country];
    return countries.some((country) => scope.accepts(country));
  });
  return { inScope, outOfScope: notices.length - inScope.length };
}
