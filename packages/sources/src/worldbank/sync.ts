import { type SyncRunStats, recordRunError } from '../sync/run-stats.js';
import { type ScopeFilter, splitByScope } from '../sync/scope.js';
import type { SourceNotice } from '../types.js';
import { type WorldBankMapOptions, mapWorldBankNotice } from './notice-mapper.js';
import type { NoticePage, WorldBankFilters, WorldBankNoticesClient } from './notices-client.js';

/** Upstream parameter that filters notices by borrower country. */
export const COUNTRY_FILTER = 'project_ctry_name';
/** Upstream parameter that filters notices by procurement method code. */
export const METHOD_FILTER = 'procurement_method_code';

/** One filtered walk of the newest notices. */
export interface WorldBankSyncRequest {
  /** `global`, the country name, or the explicit filters — prefixes this request's errors. */
  readonly label: string;
  readonly filters: WorldBankFilters;
  readonly maxPages: number;
}

export interface WorldBankSyncPlanOptions {
  /** Store only the focus countries (legacy `INGEST_FOCUS_ONLY`). */
  readonly focusOnly: boolean;
  /** Canonical focus country names, as upstream spells them. */
  readonly focusCountries: readonly string[];
  /** Filters an operator asked for; honoured exactly as given. */
  readonly explicitFilters?: WorldBankFilters;
  /** Page budget of a single unfiltered or explicit request. */
  readonly maxPages: number;
  /** Page budget of each country when the run is split. */
  readonly focusPagesPerCountry: number;
}

/**
 * The requests one incremental run makes.
 *
 * Under focus-only ingestion the run asks each focus country for its own
 * newest pages instead of reading the global feed. Reading globally is not
 * just wasteful there — about 96% is discarded — it is unsound: it sees the
 * newest ~2 500 notices published anywhere, so on a busy day a focus notice
 * falls past the window between two runs and nothing ever goes back for it
 * once the country partitions report complete. Ten small filtered requests
 * always reach each country's newest page.
 *
 * An operator's explicit filter wins: a console run for one country must not
 * fan out to ten. An empty focus list falls back to the global feed rather than
 * to no requests at all.
 */
export function planWorldBankSyncRequests(
  options: WorldBankSyncPlanOptions,
): WorldBankSyncRequest[] {
  if (options.explicitFilters !== undefined) {
    const label = Object.entries(options.explicitFilters)
      .map(([name, value]) => `${name}=${value}`)
      .join('&');
    return [
      {
        label: label === '' ? 'global' : label,
        filters: options.explicitFilters,
        maxPages: options.maxPages,
      },
    ];
  }
  const countries = [...new Set(options.focusCountries.map((name) => name.trim()))].filter(
    (name) => name !== '',
  );
  if (options.focusOnly && countries.length > 0) {
    return countries.map((country) => ({
      label: country,
      filters: { [COUNTRY_FILTER]: country },
      maxPages: options.focusPagesPerCountry,
    }));
  }
  return [{ label: 'global', filters: {}, maxPages: options.maxPages }];
}

/** A page of notices ready for `planUpserts`: valid, in scope, mapped. */
export interface WorldBankPageBatch {
  readonly request: WorldBankSyncRequest;
  readonly offset: number;
  readonly total: number | null;
  readonly notices: readonly SourceNotice[];
}

export interface WorldBankWalkOptions {
  readonly client: Pick<WorldBankNoticesClient, 'iteratePages'>;
  readonly requests: readonly WorldBankSyncRequest[];
  readonly rowsPerPage: number;
  /** Accumulates the run record as the walk goes; see `SyncRunStats`. */
  readonly stats: SyncRunStats;
  readonly scope: ScopeFilter;
  readonly mapOptions: WorldBankMapOptions;
  readonly signal?: AbortSignal;
}

/**
 * Walks every request in turn and yields one batch per fetched page. Failed
 * pages are counted and stepped over; the run record says which. The worker
 * writes each batch (one transaction per page) before pulling the next.
 */
export async function* walkWorldBankSync(
  options: WorldBankWalkOptions,
): AsyncGenerator<WorldBankPageBatch> {
  const { stats } = options;
  stats.scopeWidened ||= options.scope.widened;
  for (const request of options.requests) {
    stats.pagesRequested += request.maxPages;
    const pages = options.client.iteratePages({
      maxPages: request.maxPages,
      rows: options.rowsPerPage,
      filters: request.filters,
      signal: options.signal,
    });
    for await (const result of pages) {
      if (!result.ok) {
        stats.pagesFailed += 1;
        recordRunError(stats, `${request.label}: ${result.error.message}`);
        continue;
      }
      stats.pagesFetched += 1;
      // One request's total is the feed's total; summed over a per-country
      // split it would describe nothing, so the combined run records none.
      if (options.requests.length === 1) {
        stats.upstreamTotal = result.page.total ?? stats.upstreamTotal;
      }
      const notices = mapNoticePage(
        result.page,
        request.label,
        options.scope,
        options.mapOptions,
        stats,
      );
      yield { request, offset: result.page.offset, total: result.page.total, notices };
    }
  }
}

/**
 * Maps one page and applies the ingest gate, counting what was seen, what was
 * unusable (with the reason recorded) and what was declined as out of scope.
 * Shared by the incremental walk and the archive backfill.
 */
export function mapNoticePage(
  page: NoticePage,
  label: string,
  scope: ScopeFilter,
  mapOptions: WorldBankMapOptions,
  stats: SyncRunStats,
): SourceNotice[] {
  stats.noticesSeen += page.records.length + page.rejected.length;
  const mapped: SourceNotice[] = [];
  const issues = [...page.rejected];
  for (const record of page.records) {
    const outcome = mapWorldBankNotice(record, mapOptions);
    if (outcome.ok) {
      mapped.push(outcome.notice);
    } else {
      issues.push(outcome.issue);
    }
  }
  stats.skipped += issues.length;
  for (const issue of issues) {
    recordRunError(stats, `${label}: ${issue.ref}: ${issue.reason}`);
  }
  const { inScope, outOfScope } = splitByScope(mapped, scope);
  stats.outOfScope += outOfScope;
  return inScope;
}
