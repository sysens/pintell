import { RequirementExtractor } from '@pintell/ai/extraction';
import { describe, expect, it } from 'vitest';

import type { FeatureFlags } from '../../config/env.js';
import {
  FixedClock,
  RecordingJobProducer,
  RecordingReporter,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import {
  answer,
  EXPERIENCE_QUOTE,
  NOTICE_BODY,
  requirementRow,
  ScriptedClaude,
  SUMMARY,
} from './__fixtures__/claude.js';
import { MemoryExtractionStore } from './__fixtures__/memory-extraction-store.js';
import { ExtractNoticeHandler } from './extract-notice.handler.js';
import { FollowUpQueue } from './follow-ups.js';
import { SpendGuard } from './spend-cap.js';

const now = new Date('2026-09-24T08:00:00.000Z');
const context = testContext({ queue: 'extract', name: 'extract-notice' });

function setup(features: Partial<FeatureFlags>, claude: ScriptedClaude | null) {
  const store = new MemoryExtractionStore();
  store.notices.set('OP-1', {
    id: 'OP-1',
    noticeType: 'Invitation for Bids',
    noticeDate: '2026-09-01',
    bodyHtml: NOTICE_BODY,
    deadlineAt: new Date('2026-10-15T12:00:00.000Z'),
  });
  const jobs = new RecordingJobProducer();
  const clock = new FixedClock(now);
  const reporter = new RecordingReporter();
  const handler = new ExtractNoticeHandler(
    store,
    jobs,
    new FollowUpQueue(reporter),
    clock,
    testSettings({ extraction: true, ...features }),
    claude === null ? null : new RequirementExtractor(claude),
    new SpendGuard(store, { dailyUsd: 5, monthlyUsd: 50 }),
    reporter,
  );
  return { store, jobs, clock, handler, reporter };
}

const experienceAnswer = (confidence = 0.9) =>
  answer({
    requirements: [requirementRow('general_experience_years', EXPERIENCE_QUOTE)],
    scopeSummary: SUMMARY,
    extractionConfidence: confidence,
  });

const job = {
  noticeId: 'OP-1',
  layers: ['L1' as const, 'L2' as const],
  force: false,
  reason: 'new_notice' as const,
};

describe('ExtractNoticeHandler', () => {
  it('reads an automatic follow-up with the free rules alone while EXTRACTION_ENABLED is off', async () => {
    const claude = new ScriptedClaude();
    const { handler, store } = setup({ extraction: false }, claude);
    await expect(handler.handle(job, context)).resolves.toMatchObject({ layers: 'L1' });
    expect(store.runs.map((run) => run.layers)).toEqual([['L1']]);
    expect(claude.requests).toEqual([]);
    // Nothing free asked for: nothing to run.
    await expect(handler.handle({ ...job, layers: ['L2'] }, context)).resolves.toEqual({
      skipped: 'extraction_disabled',
    });
  });

  it('still reads a notice an operator or an organization asked for when the switch is off', async () => {
    for (const reason of ['operator', 'requested'] as const) {
      const { handler, store } = setup(
        { extraction: false },
        new ScriptedClaude(experienceAnswer()),
      );
      const result = await handler.handle({ ...job, reason }, context);
      expect(result).toMatchObject({ status: 'ok', layers: 'L1,L2', requirements: 3 });
      expect(store.runs).toHaveLength(1);
    }
  });

  it('reads a requested tender in full when a new document triggers it, with its summary', async () => {
    const { handler, store, jobs } = setup(
      { extraction: false },
      new ScriptedClaude(experienceAnswer()),
    );
    store.requested.add('OP-1');
    const result = await handler.handle({ ...job, reason: 'new_document' }, context);
    expect(result).toMatchObject({ status: 'ok', layers: 'L1,L2', summary: true });
    expect(jobs.named('summarise-notice')).toEqual([]);
  });

  it('skips a notice that is not stored', async () => {
    const { handler } = setup({}, null);
    await expect(handler.handle({ ...job, noticeId: 'OP-9' }, context)).resolves.toEqual({
      skipped: 'missing',
    });
  });

  it('persists the pass with its summary and hands on scores and indexing', async () => {
    const { handler, store, jobs } = setup(
      { indexing: true },
      new ScriptedClaude(experienceAnswer()),
    );
    store.scored.set('OP-1', ['org-a', 'org-b']);
    const result = await handler.handle(job, context);
    expect(result).toMatchObject({
      status: 'ok',
      layers: 'L1,L2',
      requirements: 3,
      verified: 3,
      summary: true,
    });
    const [run] = store.runs;
    expect(run?.status).toBe('ok');
    expect(run?.write?.run.stats).toMatchObject({ reason: 'new_notice', seedKeys: 0 });
    expect(store.summaries.get('OP-1')).toMatchObject({
      scopeSummary: SUMMARY.en,
      reviewStatus: 'not_required',
    });
    expect(jobs.named('recompute-scores')[0]?.inputs).toEqual([
      { organizationId: 'org-a' },
      { organizationId: 'org-b' },
    ]);
    expect(jobs.named('index-notice')[0]?.inputs).toEqual([{ noticeId: 'OP-1' }]);
    expect(jobs.named('index-notice')[0]?.options).toEqual({ requestId: 'request-1' });
  });

  it('does not queue indexing for an indexed notice or with indexing off', async () => {
    const off = setup({ indexing: false }, new ScriptedClaude(experienceAnswer()));
    await off.handler.handle(job, context);
    expect(off.jobs.named('index-notice')).toEqual([]);
    const indexed = setup({ indexing: true }, new ScriptedClaude(experienceAnswer()));
    indexed.store.indexed.add('OP-1');
    await indexed.handler.handle(job, context);
    expect(indexed.jobs.named('index-notice')).toEqual([]);
  });

  it('does not read a notice twice at the same depth over the same sources', async () => {
    const claude = new ScriptedClaude(experienceAnswer());
    const { handler, store } = setup({}, claude);
    await handler.handle(job, context);
    await expect(handler.handle(job, context)).resolves.toMatchObject({ skipped: 'settled' });
    expect(claude.requests).toHaveLength(1);
    expect(store.runs).toHaveLength(1);
  });

  it('reads again once a usable document arrived after the last run (L-30)', async () => {
    const tor = 'The Consultant shall have a minimum of 5 years of experience. '.repeat(8);
    const claude = new ScriptedClaude(experienceAnswer(), answer(), answer());
    const { handler, store, clock } = setup({}, claude);
    const deep = { ...job, layers: ['L1' as const, 'L2' as const, 'L3' as const] };
    await handler.handle(deep, context);
    clock.current = new Date('2026-09-24T09:00:00.000Z');
    store.documents.set('OP-1', [
      {
        id: '0190c5a4-0000-7000-8000-000000000001',
        kind: 'tor',
        url: 'https://example.test/tor.pdf',
        status: 'fetched',
        textChars: tor.length,
        fetchedAt: new Date('2026-09-24T08:30:00.000Z'),
        text: tor,
      },
    ]);
    const second = await handler.handle(deep, context);
    expect(second).toMatchObject({ status: 'ok' });
    expect(store.runs[1]?.write?.run.stats).toMatchObject({ documentsOffered: 1 });
  });

  it('replaces the rows of the layers it re-ran instead of duplicating them', async () => {
    const { handler, store } = setup(
      {},
      new ScriptedClaude(experienceAnswer(), experienceAnswer()),
    );
    await handler.handle(job, context);
    await handler.handle({ ...job, force: true }, context);
    expect(store.keys.map((row) => `${row.layer}:${row.key}`).sort()).toEqual([
      'L1:annual_turnover_avg',
      'L1:bid_security',
      'L2:general_experience_years',
    ]);
  });

  it('keeps the earlier rows of a layer that failed this time', async () => {
    const { handler, store } = setup(
      {},
      new ScriptedClaude(experienceAnswer(), new Error('overloaded')),
    );
    await handler.handle(job, context);
    const second = await handler.handle({ ...job, force: true }, context);
    expect(second).toMatchObject({ status: 'degraded' });
    expect(typeof second.error === 'string' && second.error.startsWith('L2: ')).toBe(true);
    expect(store.keys.filter((row) => row.layer === 'L2')).toHaveLength(1);
    expect(store.runs[1]?.write?.scope).toEqual({ kind: 'public', replaceLayers: ['L1'] });
  });

  it('reads only the lost layer on the next job, never the ones it stored', async () => {
    const { handler, store } = setup({}, new ScriptedClaude(new Error('down'), experienceAnswer()));
    await expect(handler.handle(job, context)).resolves.toMatchObject({ status: 'degraded' });
    await expect(handler.handle(job, context)).resolves.toMatchObject({ status: 'ok' });
    expect(store.runs.map((run) => run.layers)).toEqual([['L1', 'L2'], ['L2']]);
  });

  it('asks a deeper pass only for keys the kept layers did not establish', async () => {
    const claude = new ScriptedClaude(experienceAnswer(), answer());
    const { handler, store } = setup({}, claude);
    await handler.handle(job, context);
    await handler.handle({ ...job, layers: ['L3'], reason: 'new_document' }, context);
    expect(store.runs[1]?.write?.run.stats).toMatchObject({ seedKeys: 3 });
  });

  it('queues a summary for a notice with verified rows but no summary', async () => {
    const claude = new ScriptedClaude(
      answer({ requirements: [requirementRow('general_experience_years', EXPERIENCE_QUOTE)] }),
    );
    const { handler, jobs } = setup({}, claude);
    await handler.handle(job, context);
    expect(jobs.named('summarise-notice')[0]?.inputs).toEqual([{ noticeId: 'OP-1' }]);
  });

  it('records a pass that could run no layer as failed and hands nothing on', async () => {
    const { handler, store, jobs } = setup({ indexing: true }, null);
    store.scored.set('OP-1', ['org-a']);
    const result = await handler.handle({ ...job, layers: ['L2'] }, context);
    expect(result).toMatchObject({
      status: 'failed',
      error: 'L2: not available in this deployment',
    });
    expect(store.runs[0]?.status).toBe('failed');
    expect(jobs.named('recompute-scores')).toEqual([]);
  });

  it('offers the active vocabulary: operators’ keys taught, deactivated keys sent to review', async () => {
    const claude = new ScriptedClaude(experienceAnswer());
    const { handler, store } = setup({}, claude);
    store.vocabulary = [
      ...store.vocabulary.filter((entry) => entry.key !== 'general_experience_years'),
      { key: 'site_visit_certificate', labelEn: 'Site visit certificate', description: null },
    ];
    await handler.handle({ ...job, layers: ['L2'] }, context);
    const system = JSON.stringify(claude.requests[0]?.system);
    expect(system).toContain('site_visit_certificate - Site visit certificate');
    expect(system).not.toContain('general_experience_years - ');
    expect(store.keys.map((row) => row.key)).toEqual(['other:general_experience_years']);
  });
});

describe('ExtractNoticeHandler past a spend ceiling', () => {
  it('runs the free rule layer alone and records which ceiling it met', async () => {
    const claude = new ScriptedClaude(experienceAnswer());
    const { handler, store } = setup({}, claude);
    store.spend = { todayUsd: 5.2, monthUsd: 12 };
    const result = await handler.handle(job, context);
    expect(result).toMatchObject({ status: 'ok', layers: 'L1' });
    expect(claude.requests).toHaveLength(0);
    expect(store.runs[0]?.write?.run.stats).toMatchObject({ spendCap: 'daily' });
  });

  it('skips a notice whose rule reading is already stored', async () => {
    const claude = new ScriptedClaude(experienceAnswer());
    const { handler, store } = setup({}, claude);
    store.spend = { todayUsd: 0, monthUsd: 50 };
    await handler.handle(job, context);
    await expect(handler.handle(job, context)).resolves.toMatchObject({
      skipped: 'spend_cap',
      cap: 'monthly',
    });
    expect(store.runs).toHaveLength(1);
  });
});

describe('ExtractNoticeHandler alerting', () => {
  it('reports a model failure a retry will not fix, and keeps what the rules read', async () => {
    const truncated = { ...experienceAnswer(), stop_reason: 'max_tokens' as const };
    const { handler, reporter } = setup({}, new ScriptedClaude(truncated));
    const result = await handler.handle(job, context);
    expect(result).toMatchObject({ status: 'degraded' });
    expect(reporter.errors.map((entry) => entry.tags)).toEqual([
      { queue: 'extract', layer: 'L2', reason: 'max_tokens', noticeId: 'OP-1' },
    ]);
  });

  it('does not report a transient failure', async () => {
    const { handler, reporter } = setup({}, new ScriptedClaude(new Error('overloaded')));
    await handler.handle(job, context);
    expect(reporter.errors).toEqual([]);
  });
});
