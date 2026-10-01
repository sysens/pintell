import { UpstreamHttpError } from '@pintell/sources';
import type {
  BackfillSliceOutcome,
  NoticePage,
  PartitionSpec,
  PartitionState,
} from '@pintell/sources/worldbank';
import { describe, expect, it } from 'vitest';

import { LeaseStore } from '../../infra/lease.js';
import { FixedClock, RecordingCacheTags, testContext, testSettings } from '../../testing/fakes.js';
import {
  fakeUpstreams,
  MemoryNoticeStore,
  MemorySyncRunStore,
  recordingFollowUps,
  worldBankRecord,
} from '../../testing/fakes-ingest.js';
import { BackfillSliceHandler, LeaseLostError } from './backfill-slice.handler.js';
import { NoticeWriter } from './notice-writer.js';
import { PartitionStore, type SliceCounts } from './partition-store.js';
import { UpstreamUnavailableError } from './sync-session.js';

class MemoryLeases extends LeaseStore {
  held = false;
  renewable = true;
  readonly released: string[] = [];

  acquire(): Promise<string | null> {
    return Promise.resolve(this.held ? null : 'token-1');
  }

  renew(): Promise<boolean> {
    return Promise.resolve(this.renewable);
  }

  release(_key: string, token: string): Promise<void> {
    this.released.push(token);
    return Promise.resolve();
  }
}

class MemoryPartitions extends PartitionStore {
  readonly created: PartitionSpec[] = [];
  readonly running: string[] = [];
  readonly outcomes: { outcome: BackfillSliceOutcome; counts: SliceCounts }[] = [];

  constructor(private partitions: PartitionState[] = []) {
    super();
  }

  list(): Promise<PartitionState[]> {
    return Promise.resolve([...this.partitions]);
  }

  knownCountries(): Promise<string[]> {
    return Promise.resolve([]);
  }

  create(specs: readonly PartitionSpec[]): Promise<void> {
    this.created.push(...specs);
    const updatedAt = new Date('2026-09-01T00:00:00.000Z');
    this.partitions = [
      ...this.partitions,
      ...specs.map((spec) => ({
        ...spec,
        status: 'pending' as const,
        nextOffset: 0,
        upstreamTotal: null,
        updatedAt,
      })),
    ];
    return Promise.resolve();
  }

  markRunning(key: string): Promise<void> {
    this.running.push(key);
    return Promise.resolve();
  }

  extendLease(): Promise<void> {
    return Promise.resolve();
  }

  saveOutcome(outcome: BackfillSliceOutcome, counts: SliceCounts): Promise<void> {
    this.outcomes.push({ outcome, counts });
    return Promise.resolve();
  }
}

function page(ids: readonly string[], total: number): NoticePage {
  return {
    offset: 0,
    rows: 100,
    total,
    records: ids.map((id) => worldBankRecord(id)),
    rejected: [],
  };
}

function setup(
  options: {
    partitions?: PartitionState[];
    fetch?: () => Promise<NoticePage>;
    backfill?: boolean;
  } = {},
) {
  const leases = new MemoryLeases();
  const partitions = new MemoryPartitions(options.partitions);
  const store = new MemoryNoticeStore();
  const runs = new MemorySyncRunStore();
  const clock = new FixedClock(new Date('2026-09-24T08:00:00.000Z'));
  const { dispatcher, jobs } = recordingFollowUps();
  const requests: number[] = [];
  const upstreams = fakeUpstreams({
    fetchPage: (request) => {
      requests.push(request.offset);
      return options.fetch?.() ?? Promise.resolve(page(['OP1'], 1));
    },
  });
  const handler = new BackfillSliceHandler(
    upstreams,
    partitions,
    leases,
    new NoticeWriter(store, clock),
    runs,
    dispatcher,
    new RecordingCacheTags(),
    clock,
    testSettings({ backfill: options.backfill ?? true }),
  );
  return { handler, leases, partitions, store, runs, jobs, requests };
}

const done = (key: string): PartitionState => ({
  key,
  kind: 'country',
  label: key,
  filters: {},
  status: 'completed',
  nextOffset: 100,
  upstreamTotal: 100,
  updatedAt: new Date('2026-09-01T00:00:00.000Z'),
});

describe('BackfillSliceHandler', () => {
  it('does nothing while BACKFILL_ENABLED is off', async () => {
    const { handler, requests } = setup({ backfill: false });
    await expect(handler.handle({}, testContext())).resolves.toEqual({ skipped: 'disabled' });
    expect(requests).toEqual([]);
  });

  it('skips while another slice holds the lease', async () => {
    const { handler, leases, partitions, requests } = setup();
    leases.held = true;
    await expect(handler.handle({}, testContext())).resolves.toEqual({ skipped: 'lease_held' });
    expect(partitions.running).toEqual([]);
    expect(requests).toEqual([]);
  });

  it('seeds the focus partitions, walks one slice, persists its checkpoint and releases the lease', async () => {
    const { handler, leases, partitions, store, runs } = setup();
    const result = await handler.handle({}, testContext());
    // Focus-only ingestion seeds every focus country and never `recent`.
    expect(partitions.created.map((spec) => spec.key)).toContain('country:Uzbekistan');
    expect(partitions.created.map((spec) => spec.key)).not.toContain('recent');
    expect(partitions.running).toEqual(['country:Afghanistan']);
    expect(partitions.outcomes[0]?.outcome).toMatchObject({
      partitionKey: 'country:Afghanistan',
      status: 'completed',
      finishedPartition: true,
    });
    expect(partitions.outcomes[0]?.counts).toEqual({ created: 1, updated: 0, unchanged: 0 });
    expect(store.batches[0]?.inserts.map((row) => row.id)).toEqual(['OP1']);
    expect(runs.started[0]).toMatchObject({ source: 'worldbank', trigger: 'backfill' });
    expect(runs.finished[0]?.status).toBe('success');
    expect(leases.released).toEqual(['token-1']);
    expect(result).toMatchObject({
      partition: 'country:Afghanistan',
      status: 'completed',
      created: 1,
    });
  });

  it('is a no-op once every partition is complete', async () => {
    const all = [
      'Afghanistan',
      'Armenia',
      'Azerbaijan',
      'Belarus',
      'Kazakhstan',
      'Kyrgyz Republic',
      'Moldova',
      'Russian Federation',
      'Tajikistan',
      'Uzbekistan',
    ].map((country) => done(`country:${country}`));
    const { handler, requests, runs } = setup({ partitions: all });
    await expect(handler.handle({}, testContext())).resolves.toMatchObject({
      idle: true,
      complete: true,
    });
    expect(requests).toEqual([]);
    expect(runs.started).toEqual([]);
  });

  it('stops the slice when the lease was lost, and still releases what it holds', async () => {
    const { handler, leases, partitions } = setup({
      fetch: () => Promise.resolve(page(['OP1', 'OP2'], 5000)),
    });
    leases.renewable = false;
    await expect(handler.handle({ pages: 3 }, testContext())).rejects.toBeInstanceOf(
      LeaseLostError,
    );
    expect(partitions.outcomes).toEqual([]);
    expect(leases.released).toEqual(['token-1']);
  });

  it('returns a partition whose first page failed to pending before reporting the failure', async () => {
    const { handler, partitions, runs } = setup({
      fetch: () =>
        Promise.reject(
          new UpstreamHttpError('worldbank-notices', 'https://search.worldbank.test', 503),
        ),
    });
    await expect(handler.handle({}, testContext())).rejects.toBeInstanceOf(
      UpstreamUnavailableError,
    );
    expect(partitions.outcomes[0]?.outcome).toMatchObject({
      partitionKey: 'country:Afghanistan',
      status: 'pending',
      nextOffset: 0,
      pagesFailed: 1,
    });
    expect(runs.finished[0]?.status).toBe('failed');
  });

  it('skips an operator run for a partition that no longer exists', async () => {
    const { handler } = setup();
    await expect(
      handler.handle({ partitionId: 'country:Atlantis' }, testContext()),
    ).resolves.toEqual({
      skipped: 'unknown_partition',
      partition: 'country:Atlantis',
    });
  });
});
