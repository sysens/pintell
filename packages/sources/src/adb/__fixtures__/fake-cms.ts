import { readFileSync } from 'node:fs';

import { UpstreamHttpError, UpstreamParseError } from '../../errors.js';
import { parseHtml } from '../../html/dom.js';
import { planUpserts, recordUpsertPlan } from '../../sync/decisions.js';
import { type SyncRunStats, createRunStats } from '../../sync/run-stats.js';
import type {
  CapturedFileStore,
  CountryContext,
  NoticeBatch,
  SourceNotice,
  SourceProject,
  StoredListingState,
} from '../../types.js';
import type { AdbCmsClient, ListingPageResult } from '../client.js';
import { resolveAdbConfig } from '../config.js';
import type { CapturedFiles, CsrnRecord } from '../csrn-reader.js';
import { type CsrnDetail, parseCsrnDetail } from '../detail-parser.js';
import { COUNTRY_FACET } from '../facet.js';
import { type CsrnRow, parseListingRows } from '../listing-parser.js';
import { walkAdbNotices } from '../sync.js';

/** Doubles for the ADB walk tests: a scripted CMS and a mirror of what the worker would hold. */

export const fixture = (name: string): string =>
  readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
export const NOW = new Date('2026-09-24T12:00:00Z');
export const ROWS = parseListingRows(parseHtml(fixture('listing.html'))).rows;
export const DETAIL = parseCsrnDetail(parseHtml(fixture('detail.html')));
export const EMPTY_DETAIL = DETAIL === null ? null : { ...DETAIL, countryOfAssignment: [] };

const STATE = { url: 'https://selfservice.adb.org/', document: parseHtml('') };

export type Cms = Pick<AdbCmsClient, 'iterateListingPages' | 'readCsrn' | 'assignments'>;

export interface FakeCmsOptions {
  readonly failDetails?: readonly string[];
  readonly assignments?: Record<string, string[]> | Error;
  readonly sectors?: Record<string, string[]> | Error;
  /** What each read reports about the files it offered. */
  readonly files?: CapturedFiles;
}

function filterMap(value: Record<string, string[]> | Error | undefined): Promise<Map<string, string[]>> {
  return value instanceof Error
    ? Promise.reject(value)
    : Promise.resolve(new Map(Object.entries(value ?? {})));
}

/**
 * Stands in for the CMS, as the legacy FakeCMSClient did; `detailCalls` is
 * what the hash saves, `filterCalls` what the deferred filter walk saves.
 */
export function fakeCms(
  rows: readonly CsrnRow[] | Error,
  detail: CsrnDetail | null,
  options: FakeCmsOptions = {},
) {
  const detailCalls: string[] = [];
  const filterCalls: string[] = [];
  const cms: Cms = {
    async *iterateListingPages(): AsyncGenerator<ListingPageResult> {
      yield await Promise.resolve(
        rows instanceof Error
          ? { ok: false, pageNumber: 1, error: new UpstreamHttpError('adb', 'https://x/', 503) }
          : { ok: true, page: { pageNumber: 1, rows, dropped: 0, hasNext: false, state: STATE } },
      );
    },
    readCsrn(_page, row) {
      detailCalls.push(row.csrnId);
      if (detail === null || options.failDetails?.includes(row.csrnId) === true) {
        return Promise.reject(
          new UpstreamParseError('adb', `CSRN ${row.csrnId}`, 'scripted failure'),
        );
      }
      const record: CsrnRecord = {
        profile: structuredClone(detail),
        tor: null,
        cost: null,
        dataSheet: null,
        evaluation: null,
        attachments: [],
      };
      const files = options.files ?? { captured: 0, unchanged: 0, failures: [] };
      return Promise.resolve({ record, files: structuredClone(files) });
    },
    assignments(facet) {
      filterCalls.push(facet.name);
      return filterMap(facet === COUNTRY_FACET ? options.assignments : options.sectors);
    },
  };
  return { cms, detailCalls, filterCalls };
}

/** What the worker holds: listing state for the fetch decision, content hashes for the upsert. */
export class Mirror {
  readonly rows = new Map<string, { state: StoredListingState; notice: SourceNotice }>();
  readonly projects = new Map<string, SourceProject>();

  async sync(
    cms: Cms,
    options: {
      refreshAll?: boolean;
      filter?: boolean;
      countries?: CountryContext;
      files?: CapturedFileStore;
    } = {},
  ): Promise<SyncRunStats> {
    const stats = createRunStats('adb');
    for await (const batch of walkAdbNotices({
      client: cms,
      // The reader-since date is a deployment fact; these walks test the listing alone.
      config: resolveAdbConfig({ detailReaderSince: null }),
      stats,
      now: NOW,
      lookup: (ids) => Promise.resolve(this.states(ids)),
      files: options.files ?? null,
      readFilters: options.filter ?? false,
      refreshAll: options.refreshAll ?? false,
      countries: options.countries,
    })) {
      this.write(batch, stats);
    }
    return stats;
  }

  country(id: string): string | undefined {
    return this.rows.get(id)?.state.country;
  }

  sectorLabels(id: string): readonly string[] | undefined {
    return this.rows.get(id)?.state.sectorLabels;
  }

  age(detailFetchedAt: Date): void {
    for (const row of this.rows.values()) {
      row.state = { ...row.state, detailFetchedAt };
    }
  }

  private states(ids: readonly string[]): Map<string, StoredListingState> {
    return new Map(
      ids.flatMap((id) => {
        const row = this.rows.get(id);
        return row === undefined ? [] : [[id, row.state] as const];
      }),
    );
  }

  private write(batch: NoticeBatch, stats: SyncRunStats): void {
    const hashes = new Map([...this.rows].map(([id, row]) => [id, row.notice.contentHash]));
    recordUpsertPlan(stats, planUpserts(batch.notices, hashes));
    for (const notice of batch.notices) {
      const state = {
        listingHash: notice.listingHash ?? '',
        detailFetchedAt: NOW,
        country: notice.country,
        countries: notice.countries,
        sectorLabels: notice.opportunity.sectorLabels,
      };
      this.rows.set(notice.id, { state, notice });
    }
    for (const correction of batch.countryCorrections) {
      const row = this.rows.get(correction.id);
      if (row !== undefined) {
        row.state = { ...row.state, country: correction.country, countries: correction.countries };
      }
    }
    for (const correction of batch.sectorCorrections) {
      const row = this.rows.get(correction.id);
      if (row !== undefined) {
        row.state = { ...row.state, sectorLabels: correction.sectorLabels };
      }
    }
    for (const project of batch.projects) {
      this.projects.set(project.id, project);
    }
  }
}
