import { UpstreamHttpError } from '@pintell/sources';
import { COUNTRY_FILTER, type NoticePageResult } from '@pintell/sources/worldbank';
import { describe, expect, it } from 'vitest';

import {
  FixedClock,
  MemoryLeaseStore,
  RecordingCacheTags,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import {
  fakeUpstreams,
  MemoryNoticeStore,
  MemorySyncRunStore,
  recordingFollowUps,
  worldBankRecord,
} from '../../testing/fakes-ingest.js';
import { NoticeWriter } from './notice-writer.js';
import { UpstreamUnavailableError } from './sync-session.js';
import { explicitFilters, SyncWorldBankHandler } from './sync-worldbank.handler.js';

function setup(pages: (filters: Readonly<Record<string, string>>) => readonly NoticePageResult[]) {
  const seen: Readonly<Record<string, string>>[] = [];
  const store = new MemoryNoticeStore();
  const runs = new MemorySyncRunStore();
  const cache = new RecordingCacheTags();
  const clock = new FixedClock(new Date('2026-09-24T08:00:00.000Z'));
  const { dispatcher, jobs } = recordingFollowUps();
  const handler = new SyncWorldBankHandler(
    fakeUpstreams({
      pages: (filters) => {
        seen.push(filters);
        return pages(filters);
      },
    }),
    new NoticeWriter(store, clock),
    runs,
    dispatcher,
    cache,
    clock,
    testSettings(),
    new MemoryLeaseStore(),
  );
  return { handler, seen, store, runs, cache, jobs };
}

const ok = (records: ReturnType<typeof worldBankRecord>[]): NoticePageResult => ({
  ok: true,
  page: { offset: 0, rows: 100, total: records.length, records, rejected: [] },
});

describe('SyncWorldBankHandler', () => {
  it('asks each focus country for its own newest pages and stores what is in scope', async () => {
    const { handler, seen, store, runs, cache, jobs } = setup((filters) =>
      filters[COUNTRY_FILTER] === 'Uzbekistan'
        ? [ok([worldBankRecord('OP1'), worldBankRecord('OP2', 'India')])]
        : [ok([])],
    );
    const result = await handler.handle({ trigger: 'schedule' }, testContext());
    expect(seen).toHaveLength(10);
    expect(store.batches.flatMap((batch) => batch.inserts.map((row) => row.id))).toEqual(['OP1']);
    expect(result).toMatchObject({ status: 'success', created: 1, outOfScope: 1 });
    expect(runs.finished[0]).toMatchObject({ runId: 'run-1', status: 'success' });
    expect(cache.bumped).toEqual(['tenders']);
    expect(jobs.calls.map((call) => call.name).sort()).toEqual([
      'discover-links',
      'extract-notice',
      'saved-search-digest',
    ]);
    expect(jobs.named('saved-search-digest')[0]?.inputs).toEqual([{ frequency: 'instant' }]);
    expect(jobs.calls.every((call) => call.options.requestId === 'request-1')).toBe(true);
  });

  it('honours an operator filter exactly, without fanning out', async () => {
    const { handler, seen } = setup(() => [ok([])]);
    await handler.handle(
      { trigger: 'operator', country: 'Kazakhstan', methodCode: 'QCBS' },
      testContext(),
    );
    expect(seen).toEqual([{ project_ctry_name: 'Kazakhstan', procurement_method_code: 'QCBS' }]);
  });

  it('records the run as failed and raises for a retry when nothing could be read', async () => {
    const failure = new UpstreamHttpError(
      'worldbank-notices',
      'https://search.worldbank.test',
      503,
    );
    const { handler, runs, cache } = setup(() => [{ ok: false, offset: 0, error: failure }]);
    await expect(handler.handle({ trigger: 'schedule' }, testContext())).rejects.toBeInstanceOf(
      UpstreamUnavailableError,
    );
    expect(runs.finished[0]?.status).toBe('failed');
    expect(cache.bumped).toEqual([]);
  });

  it('writes nothing and bumps no cache when every notice is unchanged', async () => {
    const { handler, cache, jobs } = setup(() => [ok([])]);
    await expect(handler.handle({ trigger: 'schedule' }, testContext())).resolves.toMatchObject({
      created: 0,
      updated: 0,
    });
    expect(cache.bumped).toEqual([]);
    expect(jobs.calls).toEqual([]);
  });
});

describe('explicitFilters', () => {
  it('is undefined for a periodic run and exact for an operator run', () => {
    expect(explicitFilters({})).toBeUndefined();
    expect(explicitFilters({ methodCode: 'CQS' })).toEqual({ procurement_method_code: 'CQS' });
  });
});
