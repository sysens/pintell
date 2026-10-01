import type { JsonObject } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { UpstreamHttpError } from '../errors.js';
import { normaliseCountryName } from '../shared/text.js';
import { planUpserts } from '../sync/decisions.js';
import { createRunStats, resolveRunStatus } from '../sync/run-stats.js';
import { createScopeFilter } from '../sync/scope.js';
import type { NoticePageResult, WorldBankFilters } from './notices-client.js';
import {
  type WorldBankPageBatch,
  type WorldBankSyncRequest,
  planWorldBankSyncRequests,
  walkWorldBankSync,
} from './sync.js';

const CIS_PLUS = [
  'Armenia',
  'Azerbaijan',
  'Belarus',
  'Kazakhstan',
  'Kyrgyz Republic',
  'Moldova',
  'Russian Federation',
  'Tajikistan',
  'Uzbekistan',
  'Afghanistan',
];
const BUDGETS = { maxPages: 25, focusPagesPerCountry: 2 };
const MAP_OPTIONS = { noticeDetailUrlTemplate: 'https://example.org/{id}' };

function payload(id: string, country = 'Kenya'): JsonObject {
  return { id, notice_type: 'Invitation for Bids', project_ctry_name: country };
}

function page(records: JsonObject[], offset = 0): NoticePageResult {
  return { ok: true, page: { offset, rows: 100, total: 2, records, rejected: [] } };
}

const failure: NoticePageResult = {
  ok: false,
  offset: 100,
  error: new UpstreamHttpError('worldbank-notices', 'https://x/', 503),
};

/** Replays scripted pages per request, as the legacy FakeClient did. */
function fakeClient(pagesByLabel: (filters: WorldBankFilters) => NoticePageResult[]) {
  const asked: WorldBankFilters[] = [];
  return {
    asked,
    client: {
      async *iteratePages(options: { readonly filters?: WorldBankFilters }) {
        const filters = options.filters ?? {};
        asked.push(filters);
        for (const result of pagesByLabel(filters)) {
          yield await Promise.resolve(result);
        }
      },
    },
  };
}

async function walk(
  requests: WorldBankSyncRequest[],
  pages: (filters: WorldBankFilters) => NoticePageResult[],
  focusOnly = false,
) {
  const stats = createRunStats('worldbank');
  const fake = fakeClient(pages);
  const batches: WorldBankPageBatch[] = [];
  const scope = createScopeFilter({
    focusOnly,
    focusCountries: new Set(CIS_PLUS),
    canonicalCountry: (name) =>
      name === 'Kyrgyzstan' ? 'Kyrgyz Republic' : normaliseCountryName(name),
  });
  for await (const batch of walkWorldBankSync({
    client: fake.client,
    requests,
    rowsPerPage: 100,
    stats,
    scope,
    mapOptions: MAP_OPTIONS,
  })) {
    batches.push(batch);
  }
  return { stats, batches, asked: fake.asked };
}

describe('planWorldBankSyncRequests', () => {
  it('asks each focus country for its own newest pages under focus-only ingestion', () => {
    const requests = planWorldBankSyncRequests({
      focusOnly: true,
      focusCountries: CIS_PLUS,
      ...BUDGETS,
    });

    expect(requests.map((request) => request.filters.project_ctry_name).sort()).toEqual(
      [...CIS_PLUS].sort(),
    );
    expect(requests.every((request) => request.maxPages === 2)).toBe(true);
  });

  it('reads the global feed once without the gate', () => {
    expect(
      planWorldBankSyncRequests({ focusOnly: false, focusCountries: CIS_PLUS, ...BUDGETS }),
    ).toEqual([{ label: 'global', filters: {}, maxPages: 25 }]);
  });

  it('honours an explicit filter as given: a console run for one country does not fan out', () => {
    expect(
      planWorldBankSyncRequests({
        focusOnly: true,
        focusCountries: CIS_PLUS,
        explicitFilters: { project_ctry_name: 'Uzbekistan' },
        ...BUDGETS,
      }),
    ).toEqual([
      {
        label: 'project_ctry_name=Uzbekistan',
        filters: { project_ctry_name: 'Uzbekistan' },
        maxPages: 25,
      },
    ]);
  });

  it('falls back to the global feed when the focus list is empty', () => {
    expect(
      planWorldBankSyncRequests({ focusOnly: true, focusCountries: [' '], ...BUDGETS }),
    ).toHaveLength(1);
  });
});

describe('walkWorldBankSync', () => {
  const global: WorldBankSyncRequest[] = [{ label: 'global', filters: {}, maxPages: 3 }];

  it('maps every page and records the run', async () => {
    const { stats, batches } = await walk(global, () => [page([payload('OP1'), payload('OP2')])]);

    expect(batches.flatMap((batch) => batch.notices.map((notice) => notice.id))).toEqual([
      'OP1',
      'OP2',
    ]);
    expect(stats).toMatchObject({
      pagesRequested: 3,
      pagesFetched: 1,
      noticesSeen: 2,
      upstreamTotal: 2,
    });
    expect(resolveRunStatus(stats)).toBe('success');
  });

  it('does not let a failed page abort the run: the run is partial', async () => {
    const { stats, batches } = await walk(global, () => [
      page([payload('OP1')]),
      failure,
      page([payload('OP2')], 200),
    ]);

    expect(batches).toHaveLength(2);
    expect(stats).toMatchObject({ pagesFetched: 2, pagesFailed: 1 });
    expect(stats.errors[0]).toContain('global: worldbank-notices');
    expect(resolveRunStatus(stats)).toBe('partial');
  });

  it('records a run where nothing could be fetched as failed', async () => {
    const { stats, batches } = await walk(global, () => [failure, failure]);

    expect(batches).toEqual([]);
    expect(resolveRunStatus(stats)).toBe('failed');
  });

  it('skips a payload without an id, not fatally, and says why', async () => {
    const { stats, batches } = await walk(global, () => [
      page([{ notice_type: 'x' }, payload('OP1')]),
    ]);

    expect(batches[0]?.notices).toHaveLength(1);
    expect(stats.skipped).toBe(1);
    expect(stats.errors).toEqual(['global: record without id: no id']);
  });

  it('declines out-of-scope countries on the way in and counts them apart', async () => {
    const { stats, batches } = await walk(
      global,
      () => [
        page([
          payload('OP-IN', 'Uzbekistan'),
          payload('OP-KG', 'Kyrgyzstan'),
          payload('OP-OUT', 'Bangladesh'),
        ]),
      ],
      true,
    );

    expect(batches[0]?.notices.map((notice) => notice.id)).toEqual(['OP-IN', 'OP-KG']);
    expect(stats.outOfScope).toBe(1);
  });

  it('walks one filtered request per country and reports them as one run', async () => {
    const requests = planWorldBankSyncRequests({
      focusOnly: true,
      focusCountries: CIS_PLUS,
      ...BUDGETS,
    });
    const { stats, asked, batches } = await walk(
      requests,
      (filters) => [
        page([payload(`OP-${filters.project_ctry_name ?? ''}`, filters.project_ctry_name)]),
      ],
      true,
    );

    expect(asked).toHaveLength(CIS_PLUS.length);
    // A per-country total summed into one run would describe nothing.
    expect(stats.upstreamTotal).toBeNull();
    expect(stats.pagesRequested).toBe(CIS_PLUS.length * 2);
    expect(batches).toHaveLength(CIS_PLUS.length);
    const plan = planUpserts(
      batches.flatMap((batch) => batch.notices),
      new Map(),
    );
    expect(plan.create).toHaveLength(CIS_PLUS.length);
  });
});
