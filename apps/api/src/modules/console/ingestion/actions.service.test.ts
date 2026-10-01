import { describe, expect, it } from 'vitest';

import { actor, AuditRecorder, consoleSettings, FakeJobs } from '../testing/console-fakes.js';
import { ActionsService, type NoticeLookup } from './actions.service.js';

function setup(options: { modelAvailable?: boolean } = {}) {
  const lookup: NoticeLookup = {
    noticeExists: (id) => Promise.resolve(id === 'OP00312345'),
    findPartition: () => Promise.resolve(null),
  };
  const jobs = new FakeJobs();
  const audit = new AuditRecorder();
  const service = new ActionsService(
    lookup,
    jobs,
    audit,
    consoleSettings({ modelAvailable: options.modelAvailable ?? true }),
  );
  return { service, jobs, audit };
}

describe('ActionsService', () => {
  it('queues the source sync as an operator run and audits the job', async () => {
    const { service, jobs, audit } = setup();
    const accepted = await service.sync(
      { source: 'worldbank', pages: 3, refreshProfiles: false },
      actor,
    );
    expect(accepted).toEqual({ jobId: 'job-1', queue: 'ingest' });
    expect(jobs.queued[0]).toEqual({
      queue: 'ingest',
      name: 'sync-worldbank',
      input: { trigger: 'operator', pages: 3 },
    });
    expect(audit.entries[0]).toMatchObject({
      action: 'sync.trigger',
      targetType: 'job',
      targetId: 'job-1',
      metadata: { source: 'worldbank', queue: 'ingest' },
    });
  });

  it('queues a refresh of every bank logo and audits it', async () => {
    const { service, jobs, audit } = setup();
    expect(await service.sourceLogos(actor)).toEqual({ jobId: 'job-1', queue: 'ingest' });
    expect(jobs.queued[0]).toEqual({ queue: 'ingest', name: 'refresh-source-logos', input: {} });
    expect(audit.entries[0]).toMatchObject({ action: 'logos.trigger', targetId: 'job-1' });
  });

  it('turns a page count the job refuses into a 400 before anything is queued', async () => {
    const { service, jobs } = setup();
    await expect(
      service.sync({ source: 'adb', pages: 120, refreshProfiles: false }, actor),
    ).rejects.toMatchObject({
      code: 'invalid',
      status: 400,
      fields: [{ path: 'pages', code: 'too_big' }],
    });
    await expect(
      service.sync({ source: 'ebrd', pages: 2, refreshProfiles: false }, actor),
    ).rejects.toMatchObject({
      status: 400,
    });
    expect(jobs.queued).toEqual([]);
  });

  it('narrows a World Bank run and forces a listing profile refresh', async () => {
    const { service, jobs, audit } = setup();
    await service.sync(
      {
        source: 'worldbank',
        country: 'Uzbekistan',
        methodCode: 'QCBS',
        rows: 50,
        refreshProfiles: false,
      },
      actor,
    );
    await service.sync({ source: 'ebrd', refreshProfiles: true }, actor);
    expect(jobs.queued.map((job) => job.input)).toEqual([
      { trigger: 'operator', country: 'Uzbekistan', methodCode: 'QCBS', rows: 50 },
      { trigger: 'operator', refreshProfiles: true },
    ]);
    expect(audit.entries[0]?.metadata).toMatchObject({
      country: 'Uzbekistan',
      methodCode: 'QCBS',
      rows: 50,
      refreshProfiles: false,
    });
  });

  it("queues AIIB's static register without page or profile options", async () => {
    const { service, jobs } = setup();
    await service.sync({ source: 'aiib', refreshProfiles: false }, actor);
    expect(jobs.queued[0]).toEqual({
      queue: 'ingest',
      name: 'sync-aiib',
      input: { trigger: 'operator' },
    });
    await expect(
      service.sync({ source: 'aiib', pages: 1, refreshProfiles: false }, actor),
    ).rejects.toMatchObject({ status: 400, fields: [{ path: 'pages', code: 'unsupported' }] });
    await expect(
      service.sync({ source: 'aiib', refreshProfiles: true }, actor),
    ).rejects.toMatchObject({
      status: 400,
      fields: [{ path: 'refreshProfiles', code: 'unsupported' }],
    });
  });

  it('names the knob a source cannot honour instead of dropping it', async () => {
    const { service, jobs } = setup();
    await expect(
      service.sync({ source: 'adb', country: 'Uzbekistan', refreshProfiles: false }, actor),
    ).rejects.toMatchObject({ status: 400, fields: [{ path: 'country', code: 'unsupported' }] });
    await expect(
      service.sync({ source: 'worldbank', refreshProfiles: true }, actor),
    ).rejects.toMatchObject({ fields: [{ path: 'refreshProfiles', code: 'unsupported' }] });
    expect(jobs.queued).toEqual([]);
  });

  it('passes rows per page to the archive slice', async () => {
    const { service, jobs } = setup();
    await service.backfill({ pages: 5, rows: 250 }, actor);
    expect(jobs.queued[0]?.input).toEqual({ pages: 5, rows: 250 });
  });

  it('queues one enrichment job per step, validating every step first', async () => {
    const { service, jobs } = setup();
    await expect(
      service.enrich({ steps: ['classify', 'enrich_websites'], limit: 400 }, actor),
    ).rejects.toMatchObject({ status: 400 });
    expect(jobs.queued).toEqual([]);

    const accepted = await service.enrich(
      { steps: ['classify', 'parse_awards'], limit: 50 },
      actor,
    );
    expect(jobs.queued.map((job) => job.name)).toEqual(['classify', 'parse-awards']);
    expect(accepted).toEqual({ jobId: 'job-1,job-2', queue: 'enrich' });
  });

  it('extracts one notice at the deepest affordable depth, or refuses paid layers without a key', async () => {
    const { service, jobs } = setup();
    await service.extract({ noticeId: 'OP00312345', force: true }, actor);
    expect(jobs.queued[0]).toEqual({
      queue: 'extract',
      name: 'extract-notice',
      input: {
        noticeId: 'OP00312345',
        layers: ['L1', 'L2', 'L3'],
        force: true,
        reason: 'operator',
      },
    });
    await expect(service.extract({ noticeId: 'OP404', force: false }, actor)).rejects.toMatchObject(
      {
        status: 404,
      },
    );

    const free = setup({ modelAvailable: false });
    await expect(
      free.service.extract({ layers: ['L1', 'L3'], force: false }, actor),
    ).rejects.toMatchObject({ code: 'feature_disabled' });
    await free.service.extract({ limit: 10, force: false }, actor);
    expect(free.jobs.queued[0]).toEqual({
      queue: 'extract',
      name: 'extract-pending',
      input: { force: false, limit: 10 },
    });
  });

  it('refuses a partition key that does not exist', async () => {
    const { service } = setup();
    await expect(
      service.backfill({ partitionKey: 'country:Atlantis' }, actor),
    ).rejects.toMatchObject({ code: 'unknown_partition', status: 404 });
  });
});
