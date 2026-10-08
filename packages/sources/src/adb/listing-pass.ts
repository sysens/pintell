import { ensureError } from '@pintell/contracts';

import { expectUpstreamFailure } from '../errors.js';
import { listingHash } from '../shared/hash.js';
import { mapSectors } from '../shared/opportunity.js';
import { PLAIN_COUNTRY_CONTEXT } from '../shared/text.js';
import {
  type DetailFetchReason,
  countryCorrection,
  decideDetailFetch,
  sectorCorrection,
} from '../sync/decisions.js';
import { recordRunError } from '../sync/run-stats.js';
import type {
  CountryContext,
  CountryCorrection,
  NoticeBatch,
  SectorCorrection,
  SourceNotice,
  SourceProject,
  StoredListingState,
} from '../types.js';
import type { ListingPage } from './client.js';
import { type Placement, placeFromAssignments } from './countries.js';
import { type CsrnRow, csrnListingValues } from './listing-parser.js';
import { adbNoticeId, mapCsrn } from './mapper.js';
import { csrnProject } from './projects.js';
import { ADB_SECTOR_TABLE } from './sectors.js';
import type { AdbWalkOptions } from './sync.js';

/** What the listing's own filters say about each CSRN; a null map is a filter not read. */
export interface FilterMaps {
  readonly countries: ReadonlyMap<string, readonly string[]> | null;
  readonly sectors: ReadonlyMap<string, readonly string[]> | null;
}

/** How one walk of the listing treats its rows (see `walkAdbNotices`). */
export interface ListingPass {
  readonly filters: FilterMaps;
  /** Set on the first walk when the filters may follow: rows they must file wait for them. */
  readonly deferring: boolean;
  /** Ids the first walk left waiting; the second reports these and only corrects the rest. */
  readonly deferred: Set<string>;
  readonly first: boolean;
}

/** Where a read files its notice. */
interface Filing {
  readonly place: Placement | null;
  readonly sectors: readonly string[];
}

export async function processPage(
  page: ListingPage,
  pass: ListingPass,
  options: AdbWalkOptions,
): Promise<NoticeBatch> {
  const { stats } = options;
  const countries = options.countries ?? PLAIN_COUNTRY_CONTEXT;
  const rows = new Map<string, CsrnRow>();
  for (const row of page.rows) {
    // A page can repeat a row; the last copy wins, as upstream ordering intends.
    rows.set(adbNoticeId(row.csrnId), row);
  }
  const stored =
    rows.size === 0
      ? new Map<string, StoredListingState>()
      : await options.lookup([...rows.keys()]);
  const notices: SourceNotice[] = [];
  const projects = new Map<string, SourceProject>();
  const unchangedIds: string[] = [];
  const countryCorrections: CountryCorrection[] = [];
  const sectorCorrections: SectorCorrection[] = [];

  for (const [id, row] of rows) {
    const current = stored.get(id);
    const decision = decideDetailFetch(listingHash(csrnListingValues(row)), current, {
      now: options.now,
      refreshDays: options.config.detailRefreshDays,
      readerSince: options.config.detailReaderSince,
      staleBudget: options.config.maxRefreshesPerRun - stats.detailsRefreshed,
      refreshAll: options.refreshAll === true,
    });
    if (decision.fetch && pass.deferring && decision.reason !== 'stale') {
      pass.deferred.add(id);
      continue;
    }
    if (decision.fetch) {
      if (decision.reason === 'stale' || decision.reason === 'forced') {
        stats.detailsRefreshed += 1;
      }
      const filing = fileRead(row, current, decision.reason, pass.filters, countries);
      const read = await readNotice(page, row, id, filing, options);
      if (read !== null) {
        notices.push(read.notice);
        if (read.project !== null) {
          projects.set(read.project.id, read.project);
        }
      }
      continue;
    }
    if (pass.first || pass.deferred.has(id)) {
      unchangedIds.push(id);
      stats.unchanged += 1;
    }
    if (current === undefined) {
      continue;
    }
    // The filters can move a notice without its row changing, so placement
    // is checked here too: a column update, not a read.
    const assigned = pass.filters.countries?.get(row.csrnId);
    const moved =
      assigned === undefined
        ? null
        : countryCorrection(id, placeFromAssignments(assigned, countries), current);
    if (moved !== null) {
      countryCorrections.push(moved);
      stats.countriesCorrected += 1;
    }
    const labels = pass.filters.sectors?.get(row.csrnId);
    const resectored =
      labels === undefined
        ? null
        : sectorCorrection(id, labels, mapSectors(labels, ADB_SECTOR_TABLE), current);
    if (resectored !== null) {
      sectorCorrections.push(resectored);
    }
  }
  return {
    notices,
    unchangedIds,
    countryCorrections,
    sectorCorrections,
    projects: [...projects.values()],
  };
}

/**
 * Where a read files its notice. The filters decide when they were read.
 * Without them a stale re-read keeps the stored placement — so it costs no
 * filter walk — and any other read is placed by what its own page says;
 * sectors, which only the filter publishes, stay as stored.
 */
function fileRead(
  row: CsrnRow,
  stored: StoredListingState | undefined,
  reason: DetailFetchReason,
  filters: FilterMaps,
  countries: CountryContext,
): Filing {
  const assigned = filters.countries?.get(row.csrnId);
  let place: Placement | null = null;
  if (assigned !== undefined) {
    place = placeFromAssignments(assigned, countries);
  } else if (filters.countries === null && reason === 'stale' && stored !== undefined) {
    place = { country: stored.country, countries: stored.countries };
  }
  const sectors =
    filters.sectors === null
      ? (stored?.sectorLabels ?? [])
      : (filters.sectors.get(row.csrnId) ?? []);
  return { place, sectors };
}

async function readNotice(
  page: ListingPage,
  row: CsrnRow,
  id: string,
  filing: Filing,
  options: AdbWalkOptions,
): Promise<{ readonly notice: SourceNotice; readonly project: SourceProject | null } | null> {
  const { stats } = options;
  let notice: SourceNotice | null;
  let project: SourceProject | null;
  try {
    const read = await options.client.readCsrn(page, row, {
      noticeId: id,
      files: options.files,
      signal: options.signal,
    });
    stats.detailsFetched += 1;
    stats.filesCaptured += read.files.captured;
    stats.filesUnchanged += read.files.unchanged;
    stats.filesFailed += read.files.failures.length;
    for (const failure of read.files.failures) {
      recordRunError(stats, `${id} file ${failure}`);
    }
    notice = mapCsrn(row, read.record, {
      countries: options.countries ?? PLAIN_COUNTRY_CONTEXT,
      place: filing.place,
      sectors: filing.sectors,
      listingUrl: options.config.listingUrl,
      portalUrl: options.config.homeUrl,
      tendersUrl: options.config.tendersUrl,
    });
    project =
      notice === null ? null : csrnProject(row, read.record, filing.sectors, notice.country);
  } catch (caught) {
    const error = expectUpstreamFailure(ensureError(caught));
    stats.detailsFailed += 1;
    recordRunError(stats, `${id}: ${error.message}`);
    return null;
  }
  if (notice === null) {
    stats.skipped += 1;
    recordRunError(stats, `${id}: row carries no usable id`);
    return null;
  }
  return { notice, project };
}
