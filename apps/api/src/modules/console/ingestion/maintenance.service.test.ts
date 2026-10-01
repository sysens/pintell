import { classificationReportSchema, harvestReportSchema } from '@pintell/contracts';
import type { QueueName } from '@pintell/jobs';
import { describe, expect, it } from 'vitest';

import type { JobSnapshot } from '../operations/job-status.service.js';
import { actor, AuditRecorder, consoleSettings, FakeJobs, NOW } from '../testing/console-fakes.js';
import type { HarvestTotals } from './coverage.repository.js';
import { type CoverageStore, harvestReport, MaintenanceService } from './maintenance.service.js';

const TOTALS: HarvestTotals = {
  total: 120,
  pending: 20,
  fetched: 60,
  accessDenied: 25,
  unreachable: 10,
  noText: 4,
  rejected: 1,
  scanned: 4,
  dueNow: 7,
  averageChars: 18_400.4,
};

const coverage: CoverageStore = {
  harvestTotals: () => Promise.resolve(TOTALS),
  harvestByKind: () => Promise.resolve([{ value: 'tor', count: 80 }]),
  recentHarvestFailures: () =>
    Promise.resolve([
      {
        id: '0199a3a0-0000-7000-8000-000000000001',
        url: 'javascript:alert(1)',
        kind: 'tor',
        status: 'access_denied',
        httpStatus: 200,
        attempts: 2,
        lastError: 'access_denied: sign-in wall',
        lastAttemptAt: NOW,
        nextAttemptAt: null,
      },
    ]),
  classificationTotals: () =>
    Promise.resolve({ notices: 40, classified: 30, unread: 5, lowConfidence: 3 }),
  byCategory: () => Promise.resolve([{ value: 'consulting', count: 30 }]),
  bySource: () => Promise.resolve([{ value: 'rules', count: 28 }]),
};

const DRY_RUN_REPORT = {
  dryRun: true,
  group: 'cis_plus',
  scanned: 10,
  outOfScope: 2,
  countries: ['India'],
  keepBlobs: false,
};

function dryRun(overrides: Partial<JobSnapshot> = {}): JobSnapshot {
  return {
    id: 'job-dry',
    queue: 'maintenance',
    name: 'prune-out-of-scope',
    state: 'completed',
    data: { apply: false, keepBlobs: false },
    result: DRY_RUN_REPORT,
    attemptsMade: 1,
    failedReason: null,
    createdAt: NOW.getTime(),
    finishedAt: NOW.getTime(),
    ...overrides,
  };
}

function setup(options: { snapshot?: JobSnapshot | null; focusOnly?: boolean } = {}) {
  const jobs = new FakeJobs();
  const audit = new AuditRecorder();
  const lookups: { queue: QueueName; id: string }[] = [];
  const service = new MaintenanceService(
    jobs,
    audit,
    {
      snapshot: (queue, id) => {
        lookups.push({ queue, id });
        return Promise.resolve(options.snapshot === undefined ? dryRun() : options.snapshot);
      },
    },
    coverage,
    consoleSettings({ focusOnly: options.focusOnly ?? true }),
  );
  return { service, jobs, audit, lookups };
}

describe('MaintenanceService prune', () => {
  it('queues a dry run and audits it', async () => {
    const { service, jobs, audit } = setup();
    await service.prune({ apply: false, keepBlobs: false }, actor);
    expect(jobs.queued[0]).toEqual({
      queue: 'maintenance',
      name: 'prune-out-of-scope',
      input: { apply: false, keepBlobs: false },
    });
    expect(audit.actions()).toEqual(['prune.dry_run']);
  });

  it('applies only after a finished dry run, keeping blobs when asked', async () => {
    const { service, jobs, audit, lookups } = setup();
    await service.prune({ apply: true, keepBlobs: true, dryRunJobId: 'job-dry' }, actor);
    expect(lookups).toEqual([{ queue: 'maintenance', id: 'job-dry' }]);
    expect(jobs.queued[0]?.input).toEqual({ apply: true, keepBlobs: true });
    expect(audit.entries[0]).toMatchObject({
      action: 'prune.apply',
      metadata: { dryRunJobId: 'job-dry', keepBlobs: true, group: 'cis_plus' },
    });
  });

  it('refuses an apply behind a missing, unfinished, refused or applied job', async () => {
    const cases: [JobSnapshot | null, number][] = [
      [null, 404],
      [dryRun({ name: 'classify' }), 404],
      [dryRun({ state: 'active' }), 409],
      [dryRun({ result: { refused: true, reason: 'unknown_group' } }), 409],
      [dryRun({ result: { ...DRY_RUN_REPORT, dryRun: false } }), 409],
    ];
    for (const [snapshot, status] of cases) {
      const { service, jobs } = setup({ snapshot });
      await expect(
        service.prune({ apply: true, keepBlobs: false, dryRunJobId: 'job-dry' }, actor),
      ).rejects.toMatchObject({ status });
      expect(jobs.queued).toEqual([]);
    }
  });

  it('refuses outright without focus-only ingestion', async () => {
    const { service, jobs } = setup({ focusOnly: false });
    await expect(service.prune({ apply: false, keepBlobs: false }, actor)).rejects.toMatchObject({
      code: 'feature_disabled',
      status: 409,
    });
    expect(jobs.queued).toEqual([]);
  });
});

describe('MaintenanceService triggers', () => {
  it('runs one half of the harvest with its own limits', async () => {
    const { service, jobs, audit } = setup();
    await service.harvest({ mode: 'fetch', fetchLimit: 25 }, actor);
    expect(jobs.queued[0]).toEqual({
      queue: 'harvest',
      name: 'discover-links',
      input: { mode: 'fetch', fetchLimit: 25 },
    });
    expect(audit.actions()).toEqual(['harvest.trigger']);
  });

  it('classifies a scope in chained batches, or exactly the named notices', async () => {
    const { service, jobs } = setup();
    await service.classify(
      { scope: 'reclassify', limit: 200, continueUntilDone: true, rulesOnly: true },
      actor,
    );
    await service.classify(
      { scope: 'selected', noticeIds: ['OP1'], continueUntilDone: true, rulesOnly: false },
      actor,
    );
    expect(jobs.queued.map((job) => job.input)).toEqual([
      { scope: 'reclassify', limit: 200, rulesOnly: true, continueUntilDone: true },
      { noticeIds: ['OP1'], rulesOnly: false, continueUntilDone: false },
    ]);
  });
});

describe('coverage reports', () => {
  it('reports the harvest reach over tried links and drops unsafe URLs', () => {
    const report = harvestReport(TOTALS, [{ value: 'tor', count: 80 }], [], NOW);
    expect(report).toMatchObject({ attempted: 100, reachableRate: 0.6, averageChars: 18_400 });
    expect(harvestReport({ ...TOTALS, pending: 120 }, [], [], NOW).reachableRate).toBeNull();
  });

  it('builds both reports in the contract shape', async () => {
    const { service } = setup();
    const harvest = harvestReportSchema.parse(await service.harvestReport(NOW));
    expect(harvest.recentFailures[0]).toMatchObject({ url: null, status: 'access_denied' });
    const classification = classificationReportSchema.parse(
      await service.classificationReport(NOW),
    );
    expect(classification.focus).toMatchObject({ notices: 40, classified: 30, unread: 5 });
    expect(classification.archive.bySource).toEqual([{ value: 'rules', count: 28, label: null }]);
    expect(classification.modelAvailable).toBe(true);
    // The switches the worker reads are reported as they are, not inferred.
    expect(harvest.scheduled).toBe(true);
    expect(classification.aiEnabled).toBe(false);
  });
});
