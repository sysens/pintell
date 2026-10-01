import { describe, expect, it } from 'vitest';

import type { ConsoleSettings } from '../shared/console-settings.js';
import { actor, AuditRecorder, consoleSettings, FakeJobs } from '../testing/console-fakes.js';
import { IndexActionsService } from './index-actions.service.js';

function setup(settings: Partial<ConsoleSettings> = {}) {
  const jobs = new FakeJobs();
  const audit = new AuditRecorder();
  const service = new IndexActionsService(
    jobs,
    audit,
    consoleSettings({ indexingEnabled: true, embeddingsAvailable: true, ...settings }),
  );
  return { service, jobs, audit };
}

const REINDEX = { kind: 'all', focus: false, dryRun: false, continueUntilDone: false } as const;

describe('IndexActionsService', () => {
  it('queues a focus re-index walked in chained batches and audits it', async () => {
    const { service, jobs, audit } = setup();
    await service.reindex(
      { ...REINDEX, kind: 'notices', focus: true, limit: 500, continueUntilDone: true },
      actor,
    );
    expect(jobs.queued[0]).toEqual({
      queue: 'index',
      name: 'reindex-scope',
      input: { kind: 'notices', focus: true, dryRun: false, continueUntilDone: true, limit: 500 },
    });
    expect(audit.entries[0]).toMatchObject({
      action: 'index.reindex',
      metadata: { kind: 'notices', focus: true, limit: 500 },
    });
  });

  it('runs a dry run with indexing off, but never a real re-index', async () => {
    const off = setup({ indexingEnabled: false });
    await off.service.reindex({ ...REINDEX, dryRun: true, continueUntilDone: true }, actor);
    expect(off.jobs.queued[0]?.input).toMatchObject({ dryRun: true, continueUntilDone: false });
    expect(off.audit.actions()).toEqual(['index.dry_run']);
    await expect(off.service.reindex(REINDEX, actor)).rejects.toMatchObject({
      code: 'feature_disabled',
      status: 409,
    });

    const keyless = setup({ embeddingsAvailable: false });
    await expect(keyless.service.reindex(REINDEX, actor)).rejects.toMatchObject({ status: 409 });
    expect(keyless.jobs.queued).toEqual([]);
  });

  it('recomputes neighbours everywhere without any paid switch', async () => {
    const { service, jobs, audit } = setup({ indexingEnabled: false, embeddingsAvailable: false });
    await service.neighbours(
      { everywhere: true, recompute: true, continueUntilDone: true, limit: 1000 },
      actor,
    );
    expect(jobs.queued[0]).toEqual({
      queue: 'index',
      name: 'recompute-neighbours',
      input: { everywhere: true, recompute: true, continueUntilDone: true, limit: 1000 },
    });
    expect(audit.actions()).toEqual(['neighbours.recompute']);
  });
});
