import { ensureError } from '@pintell/contracts';

import { expectUpstreamFailure } from '../errors.js';
import { listingHash } from '../shared/hash.js';
import { PLAIN_COUNTRY_CONTEXT } from '../shared/text.js';
import { decideDetailFetch } from '../sync/decisions.js';
import { type SyncRunStats, recordRunError } from '../sync/run-stats.js';
import type {
  CapturedFileStore,
  CountryContext,
  ListingStateLookup,
  NoticeBatch,
  SourceNotice,
} from '../types.js';
import type { EbrdClient } from './client.js';
import {
  accessedByEceppId,
  type EbrdExerciseReader,
  type ExerciseCapture,
  exerciseAttachments,
  noticeExercise,
} from './exercise-documents.js';
import type { EceppAccessedExercise } from './exercise-pages.js';
import { EBRD_OPEN_STATES, type EbrdConfig } from './config.js';
import { type EbrdRow, ebrdListingValues } from './listing-parser.js';
import { ebrdNoticeId, mapEbrdNotice } from './mapper.js';

export interface EbrdWalkOptions {
  readonly client: Pick<EbrdClient, 'fetchListing' | 'fetchDetail' | 'noticeUrl'>;
  readonly config: Pick<
    EbrdConfig,
    'detailRefreshDays' | 'detailReaderSince' | 'maxRefreshesPerRun' | 'batchSize'
  >;
  /** Accumulates the run record as the walk goes. */
  readonly stats: SyncRunStats;
  readonly lookup: ListingStateLookup;
  readonly now: Date;
  readonly countries?: CountryContext;
  /** Re-read every open notice's page: the repair path after a mapping change. */
  readonly refreshAll?: boolean;
  /**
   * Signed-in reads of the exercises the account already accessed; null without
   * an ECEPP account. A read notice page then brings its section files along.
   */
  readonly exercises?: EbrdExerciseReader | null;
  /** Where the files to read are stored; null when harvesting is off. */
  readonly files?: CapturedFileStore | null;
  readonly signal?: AbortSignal;
}

/** Whether a listing row is a live opportunity worth mirroring. */
export function isOpenEbrdRow(row: EbrdRow): boolean {
  return EBRD_OPEN_STATES.has(row.state.trim().toLowerCase());
}

/**
 * Reads the ECEPP listing and yields its open notices in batches.
 *
 * One listing request, then a notice page only for a row that is new, whose
 * listing row moved, or whose stored copy is older than `detailRefreshDays`:
 * of the ~4 000 rows the listing carries only a few dozen are open, so a
 * steady tick is one list read plus a handful of pages. Closed and awarded
 * notices are not mirrored; one that closes stays as last stored, its deadline
 * already the thing that closes it locally. An unreadable listing is a failed
 * run with nothing yielded.
 */
export async function* walkEbrdNotices(options: EbrdWalkOptions): AsyncGenerator<NoticeBatch> {
  const { stats, client } = options;
  const countries = options.countries ?? PLAIN_COUNTRY_CONTEXT;
  stats.pagesRequested += 1;
  let listing: EbrdRow[];
  try {
    listing = await client.fetchListing(options.signal);
  } catch (caught) {
    const failure = expectUpstreamFailure(ensureError(caught));
    stats.pagesFailed += 1;
    recordRunError(stats, `listing: ${failure.message}`);
    return;
  }
  stats.pagesFetched += 1;
  const rows = new Map<string, EbrdRow>();
  for (const row of listing.filter(isOpenEbrdRow)) {
    rows.set(ebrdNoticeId(row.displayId), row);
  }
  stats.noticesSeen += rows.size;
  if (rows.size === 0) {
    return;
  }
  const stored = await options.lookup([...rows.keys()]);
  const capture: ExerciseCapture | null =
    options.exercises === undefined || options.exercises === null
      ? null
      : { reader: options.exercises, files: options.files ?? null, stats, signal: options.signal };
  let accessed: Map<string, EceppAccessedExercise> | null = null;

  /** The notice with its exercise's section files, the exercise accessed if it was not. */
  const withExerciseFiles = async (
    notice: SourceNotice,
    row: EbrdRow,
    eceppId: string,
  ): Promise<SourceNotice> => {
    if (capture === null || eceppId === '') return notice;
    try {
      // Read once per run, and only once a notice page is read at all.
      accessed ??= await accessedByEceppId(capture);
      const exercise = await noticeExercise(capture, accessed, row.displayId, eceppId);
      if (exercise === null) return notice;
      return { ...notice, attachments: await exerciseAttachments(capture, exercise, notice.id) };
    } catch (caught) {
      const failure = expectUpstreamFailure(ensureError(caught));
      recordRunError(stats, `${notice.id} documents: ${failure.message}`);
      return notice;
    }
  };

  let notices: SourceNotice[] = [];
  const unchangedIds: string[] = [];
  for (const [id, row] of rows) {
    const decision = decideDetailFetch(listingHash(ebrdListingValues(row)), stored.get(id), {
      now: options.now,
      refreshDays: options.config.detailRefreshDays,
      readerSince: options.config.detailReaderSince,
      staleBudget: options.config.maxRefreshesPerRun - stats.detailsRefreshed,
      refreshAll: options.refreshAll === true,
    });
    if (!decision.fetch) {
      unchangedIds.push(id);
      stats.unchanged += 1;
      continue;
    }
    if (decision.reason === 'stale' || decision.reason === 'forced') {
      stats.detailsRefreshed += 1;
    }
    try {
      const detail = await client.fetchDetail(row.displayId, options.signal);
      stats.detailsFetched += 1;
      const notice = mapEbrdNotice(row, detail, {
        countries,
        noticeUrl: client.noticeUrl(row.displayId),
      });
      if (notice === null) {
        stats.skipped += 1;
        recordRunError(stats, `${id}: row carries no usable id`);
      } else {
        notices.push(await withExerciseFiles(notice, row, detail.eceppId));
      }
    } catch (caught) {
      const failure = expectUpstreamFailure(ensureError(caught));
      stats.detailsFailed += 1;
      recordRunError(stats, `${id}: ${failure.message}`);
    }
    if (notices.length >= options.config.batchSize) {
      yield {
        notices,
        unchangedIds: [],
        countryCorrections: [],
        sectorCorrections: [],
        projects: [],
      };
      notices = [];
    }
  }
  yield { notices, unchangedIds, countryCorrections: [], sectorCorrections: [], projects: [] };
}
