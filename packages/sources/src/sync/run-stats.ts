import type { NoticeSource, SyncRunStatus } from '@pintell/contracts';

/** Errors kept verbatim per run; the rest are only counted, so the audit row stays small. */
export const MAX_RECORDED_ERRORS = 50;

/**
 * The audit record of one sync run, one shape for every source (the worker
 * persists it as a `sync_runs` row). Counters a source cannot produce stay 0.
 *
 * Mutable on purpose: it is an accumulator handed to a walker, which counts as
 * it goes, so a run killed half-way still leaves an honest partial record.
 */
export interface SyncRunStats {
  readonly source: NoticeSource;
  /** Listing pages the run was allowed to read. */
  pagesRequested: number;
  pagesFetched: number;
  pagesFailed: number;
  /** Upstream rows seen on the listing (before scope and validity filtering). */
  noticesSeen: number;
  /** Detail pages actually opened; the gap to `noticesSeen` is what the listing hash saved. */
  detailsFetched: number;
  detailsFailed: number;
  /** Detail pages re-read because stale rather than because the row moved. */
  detailsRefreshed: number;
  created: number;
  updated: number;
  unchanged: number;
  /** Rows upstream sent that could not be used (no id, unparseable). */
  skipped: number;
  /**
   * Rows declined for lying outside the focus countries. Counted apart from
   * `skipped` because it is a scope decision: a run where it is unexpectedly 0,
   * or unexpectedly everything, is a misconfigured group, not bad upstream data.
   */
  outOfScope: number;
  upstreamTotal: number | null;
  /** ADB: notices the listing's own country filter placed. */
  countriesMapped: number;
  /** ADB: unchanged notices whose countries were corrected without a detail read. */
  countriesCorrected: number;
  /** ADB: the country filter could not be read, so countries came from the pages. */
  countryFilterFailed: boolean;
  /** Notices a listing's own sector filter placed. */
  sectorsMapped: number;
  /** The sector filter could not be read, so sectors are missing this run. */
  sectorFilterFailed: boolean;
  /** Files downloaded inside the source's session and handed to the host. */
  filesCaptured: number;
  /** Files not downloaded because the host already holds their current version. */
  filesUnchanged: number;
  filesFailed: number;
  /** Projects mirrored by the walk itself (ADB). */
  projectsMirrored: number;
  /** Focus-only ingestion was asked for with no focus countries, so nothing was filtered. */
  scopeWidened: boolean;
  /** The run stopped on an unexpected error rather than finishing its walk. */
  aborted: boolean;
  errors: string[];
  /** Every error, including those past `MAX_RECORDED_ERRORS`. */
  errorCount: number;
  /**
   * What happened on the way that was not an error but an operator should see:
   * a portal session renewed or discarded, with what the portal answered.
   */
  notes: string[];
}

export function createRunStats(source: NoticeSource, pagesRequested = 0): SyncRunStats {
  return {
    source,
    pagesRequested,
    pagesFetched: 0,
    pagesFailed: 0,
    noticesSeen: 0,
    detailsFetched: 0,
    detailsFailed: 0,
    detailsRefreshed: 0,
    created: 0,
    updated: 0,
    unchanged: 0,
    skipped: 0,
    outOfScope: 0,
    upstreamTotal: null,
    countriesMapped: 0,
    countriesCorrected: 0,
    countryFilterFailed: false,
    sectorsMapped: 0,
    sectorFilterFailed: false,
    filesCaptured: 0,
    filesUnchanged: 0,
    filesFailed: 0,
    projectsMirrored: 0,
    scopeWidened: false,
    aborted: false,
    errors: [],
    errorCount: 0,
    notes: [],
  };
}

/** Notes kept per run; a session flapping all run long must not bloat the audit row. */
export const MAX_RECORDED_NOTES = 20;

/** Records something an operator should see that did not fail the run. */
export function recordRunNote(stats: SyncRunStats, message: string): void {
  if (stats.notes.length < MAX_RECORDED_NOTES) {
    stats.notes.push(message);
  }
}

/** Records an error message; only the first `MAX_RECORDED_ERRORS` are kept verbatim. */
export function recordRunError(stats: SyncRunStats, message: string): void {
  stats.errorCount += 1;
  if (stats.errors.length < MAX_RECORDED_ERRORS) {
    stats.errors.push(message);
  }
}

/**
 * The run's final status.
 *
 * `failed` when the run aborted or read nothing at all while something failed
 * (the listing never came back); `partial` when any page, detail, captured
 * file or listing filter failed; otherwise `success`. One bad page never makes a run
 * `failed` — that label is kept for "this source gave us nothing".
 */
export function resolveRunStatus(stats: SyncRunStats): Exclude<SyncRunStatus, 'running'> {
  if (stats.aborted || (stats.pagesFetched === 0 && stats.pagesFailed > 0)) {
    return 'failed';
  }
  if (
    stats.pagesFailed > 0 ||
    stats.detailsFailed > 0 ||
    stats.filesFailed > 0 ||
    stats.countryFilterFailed ||
    stats.sectorFilterFailed
  ) {
    return 'partial';
  }
  return 'success';
}

/**
 * Folds one sub-run into a combined record (the focus sync runs one request per
 * country and reports them as one audit row). Errors are prefixed with `label`.
 */
export function mergeRunStats(target: SyncRunStats, part: SyncRunStats, label: string): void {
  target.pagesRequested += part.pagesRequested;
  target.pagesFetched += part.pagesFetched;
  target.pagesFailed += part.pagesFailed;
  target.noticesSeen += part.noticesSeen;
  target.detailsFetched += part.detailsFetched;
  target.detailsFailed += part.detailsFailed;
  target.detailsRefreshed += part.detailsRefreshed;
  target.created += part.created;
  target.updated += part.updated;
  target.unchanged += part.unchanged;
  target.skipped += part.skipped;
  target.outOfScope += part.outOfScope;
  target.countriesMapped += part.countriesMapped;
  target.countriesCorrected += part.countriesCorrected;
  target.countryFilterFailed ||= part.countryFilterFailed;
  target.sectorsMapped += part.sectorsMapped;
  target.sectorFilterFailed ||= part.sectorFilterFailed;
  target.filesCaptured += part.filesCaptured;
  target.filesUnchanged += part.filesUnchanged;
  target.filesFailed += part.filesFailed;
  target.projectsMirrored += part.projectsMirrored;
  target.scopeWidened ||= part.scopeWidened;
  target.aborted ||= part.aborted;
  for (const message of part.errors) {
    recordRunError(target, `${label}: ${message}`);
  }
  target.errorCount += part.errorCount - part.errors.length;
  for (const message of part.notes) {
    recordRunNote(target, `${label}: ${message}`);
  }
}
