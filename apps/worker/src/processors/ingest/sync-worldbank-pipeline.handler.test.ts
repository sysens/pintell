import type { JsonObject, NoticeSource } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { FixedClock, RecordingCacheTags, testContext, testSettings } from '../../testing/fakes.js';
import {
  fakeUpstreams,
  MemoryNoticeStore,
  MemorySyncRunStore,
  recordingFollowUps,
} from '../../testing/fakes-ingest.js';
import { ForecastStore } from './forecast-store.js';
import { NoticeWriter } from './notice-writer.js';
import { SyncWorldBankPipelineHandler } from './sync-worldbank-pipeline.handler.js';

class MemoryForecasts extends ForecastStore {
  readonly asked: (readonly string[])[] = [];
  kept: readonly string[] | null = null;

  constructor(private readonly advanced: ReadonlySet<string>) {
    super();
  }

  projectsWithNotices(_source: NoticeSource, ids: readonly string[]): Promise<ReadonlySet<string>> {
    this.asked.push(ids);
    return Promise.resolve(this.advanced);
  }

  retirePotential(_source: NoticeSource, keepIds: readonly string[]): Promise<readonly string[]> {
    this.kept = keepIds;
    return Promise.resolve(['WB-PIPELINE-P500001']);
  }
}

const project = (id: string): JsonObject => ({
  id,
  project_name: `Project ${id}`,
  countryshortname: 'Uzbekistan',
  pdo: 'To improve services.',
});

function setup(records: readonly JsonObject[], advanced: ReadonlySet<string> = new Set()) {
  const store = new MemoryNoticeStore();
  const forecasts = new MemoryForecasts(advanced);
  const clock = new FixedClock(new Date('2026-09-25T04:43:00.000Z'));
  const countries: (readonly string[] | null)[] = [];
  const handler = new SyncWorldBankPipelineHandler(
    fakeUpstreams({
      projects: {
        fetchProject: () => Promise.resolve(null),
        fetchDocuments: () => Promise.resolve({ records: [], truncated: false }),
        fetchPipeline: (asked) => {
          countries.push(asked);
          return Promise.resolve([...records]);
        },
      },
    }),
    new NoticeWriter(store, clock),
    forecasts,
    new MemorySyncRunStore(),
    recordingFollowUps().dispatcher,
    new RecordingCacheTags(),
    clock,
    testSettings(),
  );
  return { handler, store, forecasts, countries };
}

describe('SyncWorldBankPipelineHandler', () => {
  it('stores the focus pipeline as potential notices and retires the forecasts it dropped', async () => {
    const { handler, store, forecasts, countries } = setup(
      [project('P500002'), project('P500003')],
      new Set(['P500003']),
    );

    const result = await handler.handle({ trigger: 'schedule' }, testContext());

    expect(countries[0]).toContain('Uzbekistan');
    const inserted = store.batches.flatMap((batch) => batch.inserts);
    expect(inserted.map((row) => [row.id, row.opportunityKind])).toEqual([
      ['WB-PIPELINE-P500002', 'potential'],
    ]);
    expect(forecasts.kept).toEqual(['WB-PIPELINE-P500002']);
    expect(result).toMatchObject({ created: 1, retired: 1 });
  });

  it('removes nothing after an empty answer', async () => {
    const { handler, forecasts } = setup([]);

    const result = await handler.handle({ trigger: 'schedule' }, testContext());

    expect(forecasts.kept).toBeNull();
    expect(result).toMatchObject({ retired: 0, created: 0 });
  });
});
