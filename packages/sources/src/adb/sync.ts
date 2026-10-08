import { ensureError } from '@pintell/contracts';

import { expectUpstreamFailure } from '../errors.js';
import { type SyncRunStats, recordRunError } from '../sync/run-stats.js';
import type {
  CapturedFileStore,
  CountryContext,
  ListingStateLookup,
  NoticeBatch,
} from '../types.js';
import type { AdbCmsClient } from './client.js';
import type { AdbConfig } from './config.js';
import { COUNTRY_FACET, type Facet, SECTOR_FACET } from './facet.js';
import { type FilterMaps, type ListingPass, processPage } from './listing-pass.js';

export interface AdbWalkOptions {
  readonly client: Pick<AdbCmsClient, 'iterateListingPages' | 'readCsrn' | 'assignments'>;
  readonly config: Pick<
    AdbConfig,
    | 'maxPages'
    | 'detailRefreshDays'
    | 'detailReaderSince'
    | 'maxRefreshesPerRun'
    | 'listingUrl'
    | 'homeUrl'
    | 'tendersUrl'
  >;
  /** Accumulates the run record as the walk goes. */
  readonly stats: SyncRunStats;
  /** What the mirror holds for the ids on a listing page. */
  readonly lookup: ListingStateLookup;
  /** Where the files a CSRN's tabs list are stored; null reads the tabs and downloads nothing. */
  readonly files: CapturedFileStore | null;
  readonly now: Date;
  readonly countries?: CountryContext;
  /** Re-read every profile: the repair path after a change to how a profile is read. */
  readonly refreshAll?: boolean;
  /**
   * Read the listing's country and sector filters (about 60 requests) when a
   * new or changed notice needs them. On by default.
   */
  readonly readFilters?: boolean;
  readonly signal?: AbortSignal;
}

const NO_FILTERS: FilterMaps = { countries: null, sectors: null };

/**
 * Walks the ADB CSRN listing and yields one batch per listing page.
 *
 * A CSRN costs several requests against one application server (its profile,
 * each tab, each changed file), and so do the listing's country and sector
 * filters (about 60), so neither is read unless something needs it:
 *
 * 1. The listing is walked without the filters. A row is hashed and its CSRN
 *    read only when it is new, its row moved, or its read is older than
 *    `detailRefreshDays`; a stale re-read keeps the stored placement. A new or
 *    moved row (every row, when forced) waits for the filters instead.
 * 2. Only when rows wait are the filters read and the listing walked again, to
 *    read those rows and to correct any stored notice ADB re-filed without
 *    its row changing. A walk cannot reuse the first walk's pages: their row
 *    tokens are signed against a listing state the filter searches replace.
 *
 * A steady tick is therefore the listing pages alone, about eight requests.
 *
 * No scope gate: the whole open listing is ~190 rows, and the country is only
 * knowable from the profile or the filter, so filtering would cost a request
 * per declined row every tick. No backfill either: the listing holds open
 * notices only, and one that closes simply leaves it — its stored deadline is
 * what closes it locally.
 */
export async function* walkAdbNotices(options: AdbWalkOptions): AsyncGenerator<NoticeBatch> {
  const { stats } = options;
  stats.pagesRequested += options.config.maxPages;
  const first: ListingPass = {
    filters: NO_FILTERS,
    deferring: options.readFilters !== false,
    deferred: new Set(),
    first: true,
  };
  yield* walkListing(first, options);
  if (first.deferred.size === 0) {
    return;
  }
  const filters: FilterMaps = {
    countries: await readFilter(options, COUNTRY_FACET),
    sectors: await readFilter(options, SECTOR_FACET),
  };
  stats.countriesMapped = filters.countries?.size ?? 0;
  stats.sectorsMapped = filters.sectors?.size ?? 0;
  yield* walkListing(
    { filters, deferring: false, deferred: first.deferred, first: false },
    options,
  );
}

async function* walkListing(
  pass: ListingPass,
  options: AdbWalkOptions,
): AsyncGenerator<NoticeBatch> {
  const { stats, config } = options;
  const pages = options.client.iterateListingPages({
    maxPages: config.maxPages,
    signal: options.signal,
  });
  for await (const result of pages) {
    if (!result.ok) {
      stats.pagesFailed += 1;
      recordRunError(stats, `listing page ${result.pageNumber}: ${result.error.message}`);
      continue;
    }
    const { page } = result;
    if (pass.first) {
      stats.pagesFetched += 1;
      stats.noticesSeen += page.rows.length + page.dropped;
      if (page.dropped > 0) {
        stats.skipped += page.dropped;
        recordRunError(
          stats,
          `listing page ${page.pageNumber}: ${page.dropped} row(s) with an unreadable id dropped`,
        );
      }
      if (page.hasNext && page.pageNumber === config.maxPages) {
        recordRunError(
          stats,
          `listing continues past maxPages (${config.maxPages}); later pages unread`,
        );
      }
    }
    yield await processPage(page, pass, options);
  }
}

/**
 * One of the listing's own filters, or null when it cannot be read. Null is
 * not fatal — the notices it would have filed keep what is stored, or are
 * placed from their profile pages — but it is recorded and makes the run partial.
 */
async function readFilter(
  options: AdbWalkOptions,
  facet: Facet,
): Promise<Map<string, string[]> | null> {
  try {
    return await options.client.assignments(facet, options.signal);
  } catch (caught) {
    const error = expectUpstreamFailure(ensureError(caught));
    if (facet === COUNTRY_FACET) {
      options.stats.countryFilterFailed = true;
    } else {
      options.stats.sectorFilterFailed = true;
    }
    recordRunError(options.stats, `${facet.name}: ${error.message}`);
    return null;
  }
}
