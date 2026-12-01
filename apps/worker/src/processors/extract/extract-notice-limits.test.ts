import { describe, expect, it } from 'vitest';

import { testContext } from '../../testing/fakes.js';
import { DeferJob, WorkerShutdownError } from '../../runtime/interruptions.js';
import { answer, PARTS, ScriptedClaude } from './__fixtures__/claude.js';
import {
  experienceAnswer,
  NOTICE_JOB as job,
  setupNoticeHandler as setup,
} from './__fixtures__/notice-handler.js';
import { noticePassLease } from './extract-notice.handler.js';

const context = testContext({ queue: 'extract', name: 'extract-notice' });
const deep = { ...job, layers: ['L1' as const, 'L2' as const, 'L3' as const] };
const tor = 'The Consultant shall have a minimum of 5 years of experience. '.repeat(8);
const TOR = {
  id: '0190c5a4-0000-7000-8000-000000000001',
  kind: 'tor' as const,
  url: 'https://example.test/tor.pdf',
  status: 'fetched' as const,
  textChars: tor.length,
  fetchedAt: new Date('2026-09-20T08:30:00.000Z'),
  linkedAt: new Date('2026-09-20T08:00:00.000Z'),
  text: tor,
};

describe('ExtractNoticeHandler past a spend ceiling', () => {
  it('runs the free rule layer alone and records which ceiling it met', async () => {
    const claude = new ScriptedClaude(experienceAnswer());
    const { handler, store } = setup({}, claude);
    store.ledger.settled = { todayUsd: 5.2, monthUsd: 12 };
    const result = await handler.handle(job, context);
    expect(result).toMatchObject({ status: 'ok', layers: 'L1' });
    expect(claude.requests).toHaveLength(0);
    expect(store.runs[0]?.write?.run.stats).toMatchObject({ spendCap: 'daily' });
  });

  it('skips a notice whose rule reading is already stored', async () => {
    const claude = new ScriptedClaude(experienceAnswer());
    const { handler, store } = setup({}, claude);
    store.ledger.settled = { todayUsd: 0, monthUsd: 50 };
    await handler.handle(job, context);
    await expect(handler.handle(job, context)).resolves.toMatchObject({
      skipped: 'spend_cap',
      cap: 'monthly',
    });
    expect(store.runs).toHaveLength(1);
  });

  it('holds each call before it is made and books the real cost in its place', async () => {
    const { handler, store } = setup({}, new ScriptedClaude(experienceAnswer()));
    await handler.handle(job, context);
    // The three L2 requests of the full answer, held together at their worst case on
    // Opus 5: 8 144 prompt tokens and 16 000 output each, $0.4509 a request.
    expect(store.ledger.asked).toEqual([1.3527]);
    expect(store.ledger.holds.size).toBe(0);
    expect(store.ledger.settled.todayUsd).toBeCloseTo(3 * 0.010513, 6);
  });

  it('stops at the document that no longer fits, and that layer costs no attempt', async () => {
    const claude = new ScriptedClaude(experienceAnswer(), answer());
    const { handler, store } = setup({}, claude);
    store.documents.set('OP-1', [TOR]);
    // Room for the notice body's three requests, not for the document's after them.
    store.ledger.settled = { todayUsd: 3.5, monthUsd: 3.5 };
    const first = await handler.handle(deep, context);
    expect(first).toMatchObject({ layers: 'L1,L2,L3' });
    expect(claude.readings).toBe(1);
    expect(claude.requests).toHaveLength(PARTS);
    expect(store.runs[0]?.write?.run.stats).toMatchObject({ interruptedLayers: ['L3'] });
    expect(await store.publicRuns('OP-1')).toMatchObject([{ layers: 'L1,L2', status: 'ok' }]);
    // The next day the document is read, and only the document.
    store.ledger.settled = { todayUsd: 0, monthUsd: 4.3 };
    await expect(handler.handle(deep, context)).resolves.toMatchObject({ layers: 'L3' });
    expect(claude.readings).toBe(2);
    expect(claude.requests).toHaveLength(2 * PARTS);
  });
});

describe('ExtractNoticeHandler at shutdown', () => {
  it('stores what was read, charges no attempt for the cut-off layer, and hands the job back', async () => {
    const shutdown = new AbortController();
    shutdown.abort(new WorkerShutdownError('worker shutdown deadline passed'));
    const stopping = { ...context, signal: shutdown.signal };
    const { handler, store } = setup({}, new ScriptedClaude(new Error('request aborted')));
    await expect(handler.handle(job, stopping)).rejects.toBeInstanceOf(WorkerShutdownError);
    expect(store.runs[0]?.write?.run.stats).toMatchObject({ interruptedLayers: ['L2'] });
    // Three deploys in a row never exhaust the notice: L1 read, L2 still unread.
    expect(await store.publicRuns('OP-1')).toMatchObject([{ layers: 'L1', status: 'ok' }]);
  });

  it('still counts a failure when the job alone was cancelled', async () => {
    const cancelled = new AbortController();
    cancelled.abort(new Error('job cancelled'));
    const { handler, store } = setup({}, new ScriptedClaude(new Error('request aborted')));
    await handler.handle(job, { ...context, signal: cancelled.signal });
    expect(store.runs[0]?.write?.run.stats).not.toHaveProperty('interruptedLayers');
  });
});

describe('ExtractNoticeHandler with another pass on the notice', () => {
  it('defers the job instead of reading the notice twice at once', async () => {
    const claude = new ScriptedClaude(experienceAnswer());
    const { handler, store, leases } = setup({}, claude);
    const held = await leases.acquire(noticePassLease('OP-1').key);
    await expect(handler.handle(deep, context)).rejects.toBeInstanceOf(DeferJob);
    expect(claude.requests).toHaveLength(0);
    expect(store.runs).toHaveLength(0);
    await leases.release(noticePassLease('OP-1').key, held ?? '');
    await expect(handler.handle(job, context)).resolves.toMatchObject({ status: 'ok' });
    expect(leases.holders.size).toBe(0);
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
