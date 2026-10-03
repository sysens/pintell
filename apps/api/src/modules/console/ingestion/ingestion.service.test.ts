import { partitionSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  actor,
  AuditRecorder,
  consoleSettings,
  FakeJobs,
  FakeTransactions,
  NOW,
} from '../testing/console-fakes.js';
import type { ResetOutcome } from './ingestion.repository.js';
import { type IngestionStore, IngestionService } from './ingestion.service.js';
import { planMissingPartitions, type PartitionRow, toPartition } from './partition-plan.js';

function partition(overrides: Partial<PartitionRow> = {}): PartitionRow {
  return {
    id: 'country:Uzbekistan',
    kind: 'country',
    label: 'Uzbekistan',
    filters: { country: 'Uzbekistan' },
    status: 'running',
    nextOffset: 2500,
    total: 10_000,
    pagesDone: 25,
    pagesFailed: 1,
    createdCount: 900,
    updatedCount: 50,
    unchangedCount: 1550,
    lastError: 'HTTP 503',
    leaseUntil: null,
    startedAt: new Date('2026-09-20T00:00:00Z'),
    completedAt: null,
    updatedAt: new Date('2026-09-23T00:00:00Z'),
    ...overrides,
  };
}

function setup(
  options: { stored?: PartitionRow | null; reset?: ResetOutcome; backfill?: boolean } = {},
) {
  const stored = options.stored === undefined ? partition() : options.stored;
  const created: string[] = [];
  const transactions = new FakeTransactions();
  const store: IngestionStore = {
    transaction: transactions.run,
    syncRuns: () => Promise.resolve({ rows: [], total: 0 }),
    partitions: () => Promise.resolve({ rows: [], total: 0 }),
    findPartition: () => Promise.resolve(stored),
    partitionKeys: () => Promise.resolve(new Set(['country:Uzbekistan'])),
    knownWorldBankCountries: () => Promise.resolve(['Uzbekistan', 'India']),
    createPartitions: (specs) => {
      created.push(...specs.map((spec) => spec.key));
      return Promise.resolve(specs.length);
    },
    countPartitions: () => Promise.resolve(1 + created.length),
    partitionProgress: () =>
      Promise.resolve([
        { key: 'recent', status: 'completed', nextOffset: 100_000, upstreamTotal: 413_000 },
        { key: 'country:Uzbekistan', status: 'running', nextOffset: 2500, upstreamTotal: 10_000 },
      ]),
    noticeCount: () => Promise.resolve(4200),
    resetPartition: () =>
      Promise.resolve(
        options.reset ?? {
          status: 'reset',
          row: partition({ status: 'pending', nextOffset: 0, pagesDone: 0, lastError: null }),
        },
      ),
  };
  const audit = new AuditRecorder();
  const jobs = new FakeJobs();
  const service = new IngestionService(
    store,
    audit,
    jobs,
    consoleSettings({ backfillEnabled: options.backfill ?? true }),
  );
  return { service, audit, jobs, created, transactions };
}

describe('partition planning', () => {
  it('seeds the focus group and skips `recent` under focus-only ingestion', () => {
    const planned = planMissingPartitions({
      existingKeys: new Set(['country:Uzbekistan']),
      knownCountries: ['Uzbekistan', ' India '],
      focusOnly: true,
      focusCountries: ['Kazakhstan', 'Uzbekistan'],
    });
    expect(planned.map((spec) => spec.key)).toEqual(['country:India', 'country:Kazakhstan']);
    expect(planned[0]?.filters).toEqual({ country: 'India' });
  });

  it('creates `recent` first when the mirror is unbounded', () => {
    const planned = planMissingPartitions({
      existingKeys: new Set(),
      knownCountries: [],
      focusOnly: false,
      focusCountries: [],
    });
    expect(planned).toEqual([
      { key: 'recent', kind: 'recent', label: 'Newest notices (unfiltered)', filters: {} },
    ]);
  });

  it('maps a checkpoint to the contract with reach and progress', () => {
    const shown = toPartition(partition({ total: 250_000, nextOffset: 50_000 }));
    expect(shown).toMatchObject({
      id: 'country:Uzbekistan',
      key: 'country:Uzbekistan',
      filters: { country: 'Uzbekistan' },
      upstreamTotal: 250_000,
      reachableTotal: 100_000,
      progressPercent: 50,
    });
    expect(toPartition(partition({ status: 'subdivided' })).progressPercent).toBe(100);
  });

  it('serializes keys with colons, bars and spaces as the id', () => {
    for (const id of ['recent', 'country:Kyrgyz Republic', 'country:India|method:QCBS']) {
      expect(partitionSchema.parse(toPartition(partition({ id }))).id).toBe(id);
    }
  });
});

describe('IngestionService partitions', () => {
  it('rescans from mirrored countries and the focus group, audited in the same transaction', async () => {
    const { service, audit, created, transactions } = setup();
    const result = await service.rescan(actor);
    expect(created).toContain('country:India');
    expect(created).not.toContain('country:Uzbekistan');
    expect(created).not.toContain('recent');
    expect(result).toEqual({ created: created.length, total: created.length + 1 });
    expect(audit.actions()).toEqual(['partition.rescan']);
    expect(transactions.committed).toBe(1);
  });

  it('resets to offset 0 and records the before/after state', async () => {
    const { service, audit } = setup();
    const reset = await service.reset('country:Uzbekistan', actor, NOW);
    expect(reset).toMatchObject({ status: 'pending', nextOffset: 0, lastError: null });
    expect(audit.entries[0]?.metadata).toMatchObject({
      before: { status: 'running', nextOffset: 2500 },
      after: { status: 'pending', nextOffset: 0 },
    });
  });

  it('refuses to reset a partition a slice is walking right now', async () => {
    const { service, audit } = setup({ reset: { status: 'leased' } });
    await expect(service.reset('country:Uzbekistan', actor, NOW)).rejects.toMatchObject({
      code: 'conflict',
      status: 409,
    });
    expect(audit.entries).toEqual([]);
  });

  it('answers unknown_partition for a key that does not exist', async () => {
    const { service } = setup({ stored: null });
    await expect(service.reset('country:Atlantis', actor, NOW)).rejects.toMatchObject({
      code: 'unknown_partition',
      status: 404,
    });
    await expect(service.run('country:Atlantis', {}, actor)).rejects.toMatchObject({
      code: 'unknown_partition',
    });
  });

  it('queues one slice for exactly that partition and audits the job', async () => {
    const { service, jobs, audit } = setup();
    const accepted = await service.run('country:Uzbekistan', { pages: 5 }, actor);
    expect(accepted).toEqual({ jobId: 'job-1', queue: 'ingest' });
    expect(jobs.queued).toEqual([
      {
        queue: 'ingest',
        name: 'backfill-slice',
        input: { partitionId: 'country:Uzbekistan', pages: 5 },
      },
    ]);
    expect(audit.entries[0]).toMatchObject({
      action: 'partition.run',
      targetId: 'country:Uzbekistan',
      metadata: { jobId: 'job-1', deduplicated: false, pages: 5 },
    });
  });

  it('does not queue a walked partition or a disabled backfill', async () => {
    const done = setup({ stored: partition({ status: 'completed' }) });
    await expect(done.service.run('country:Uzbekistan', {}, actor)).rejects.toMatchObject({
      status: 409,
    });
    const disabled = setup({ backfill: false });
    await expect(disabled.service.run('country:Uzbekistan', {}, actor)).rejects.toMatchObject({
      code: 'feature_disabled',
    });
    expect([...done.jobs.queued, ...disabled.jobs.queued]).toEqual([]);
  });

  it('summarises the archive walk for the backfill tiles', async () => {
    const { service } = setup();
    expect(await service.archive()).toEqual({
      enabled: true,
      noticesStored: 4200,
      partitionsTotal: 2,
      partitionsCompleted: 1,
      partitionsPending: 1,
      percent: 50,
      rowsWalked: 102_500,
      rowsReachableKnown: 110_000,
      upstreamTotal: 413_000,
      complete: false,
    });
  });
});
