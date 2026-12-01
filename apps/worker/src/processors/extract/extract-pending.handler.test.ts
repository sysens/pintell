import { RequirementExtractor } from '@pintell/ai/extraction';
import type { RunRecord } from '@pintell/domain/compliance';
import { describe, expect, it } from 'vitest';

import {
  FixedClock,
  RecordingJobProducer,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import { ScriptedClaude } from './__fixtures__/claude.js';
import { MemoryExtractionStore } from './__fixtures__/memory-extraction-store.js';
import { CANDIDATE_CAP, ExtractPendingHandler, selectDue } from './extract-pending.handler.js';
import type { ReadCandidate } from './extraction-store.js';
import type { SweptScans } from './public-scan-sweep.js';
import { SpendGuard } from './spend-cap.js';

const now = new Date('2026-09-24T08:00:00.000Z');
const context = testContext({ queue: 'extract', name: 'extract-pending' });
const earlier = new Date('2026-09-20T08:00:00.000Z');

const run = (layers: string, status: RunRecord['status'] = 'ok'): RunRecord => ({
  layers,
  status,
  createdAt: earlier,
});

const candidates: ReadCandidate[] = [
  { noticeId: 'NEW', runs: [], latestDocumentAt: null },
  { noticeId: 'READ', runs: [run('L1,L2,L3')], latestDocumentAt: null },
  {
    noticeId: 'NEW_DOCUMENT',
    runs: [run('L1,L2,L3')],
    latestDocumentAt: new Date('2026-09-21T08:00:00.000Z'),
  },
  {
    noticeId: 'BROKEN',
    runs: [run('L1,L2,L3', 'failed'), run('L1,L2,L3', 'failed'), run('L1,L2,L3', 'failed')],
    latestDocumentAt: null,
  },
];

/** Counts the sweeps that reached the public scans' step. */
class CountingScanSweep {
  sweeps = 0;

  queue(): Promise<SweptScans> {
    this.sweeps += 1;
    return Promise.resolve({ transcriptions: 1, copies: 0 });
  }
}

function setup(extraction: boolean, withModel: boolean, group = 'cis_plus') {
  const scans = new CountingScanSweep();
  const store = new MemoryExtractionStore();
  store.candidates = candidates;
  const jobs = new RecordingJobProducer();
  const clock = new FixedClock(now);
  const handler = new ExtractPendingHandler(
    store,
    jobs,
    clock,
    testSettings({ extraction, focusCountryGroup: group }),
    withModel ? new RequirementExtractor(new ScriptedClaude()) : null,
    new SpendGuard(store.ledger, { dailyUsd: 5, monthlyUsd: 50 }, 'claude-opus-5', clock),
    scans,
  );
  return { store, jobs, handler, scans };
}

describe('selectDue', () => {
  it('offers new notices and those whose documents arrived after the last run', () => {
    const selection = selectDue(candidates, ['L1', 'L2', 'L3'], false, 25);
    // A new document is read by L3 alone: the notice body was read already.
    expect(selection.due).toEqual([
      { noticeId: 'NEW', layers: ['L1', 'L2', 'L3'] },
      { noticeId: 'NEW_DOCUMENT', layers: ['L3'] },
    ]);
    expect(selection.counts).toEqual({ read: 2, settled: 1, exhausted: 1 });
  });

  it('counts documents only when L3 is asked for', () => {
    const l1 = candidates.map((candidate) => ({
      ...candidate,
      runs: candidate.runs.map((record) => ({ ...record, layers: 'L1' })),
    }));
    expect(selectDue(l1, ['L1'], false, 25).due).toEqual([{ noticeId: 'NEW', layers: ['L1'] }]);
  });

  it('reads again only the layer a degraded run lost', () => {
    const lost: ReadCandidate = {
      noticeId: 'LOST_L2',
      runs: [{ ...run('L1,L2,L3', 'degraded'), failedLayers: ['L2'] }],
      latestDocumentAt: null,
    };
    expect(selectDue([lost], ['L1', 'L2', 'L3'], false, 25).due).toEqual([
      { noticeId: 'LOST_L2', layers: ['L2'] },
    ]);
  });

  it('reads everything on force, within the limit', () => {
    const forced = selectDue(candidates, ['L1', 'L2', 'L3'], true, 3).due;
    expect(forced.map((notice) => notice.noticeId)).toEqual(['NEW', 'READ', 'NEW_DOCUMENT']);
    expect(forced.every((notice) => notice.layers.length === 3)).toBe(true);
  });
});

describe('ExtractPendingHandler', () => {
  it('does nothing while EXTRACTION_ENABLED is off', async () => {
    const { handler, jobs } = setup(false, true);
    await expect(handler.handle({ limit: 25, force: false }, context)).resolves.toEqual({
      enabled: false,
    });
    expect(jobs.calls).toEqual([]);
  });

  it('queues the due open focus notices at the deepest layers it can pay for', async () => {
    const { handler, jobs, store, scans } = setup(true, true);
    const result = await handler.handle({ limit: 25, force: false }, context);
    expect(store.candidateQueries[0]).toMatchObject({ now, limit: CANDIDATE_CAP });
    expect(store.candidateQueries[0]?.members).toContain('Uzbekistan');
    expect(jobs.named('extract-notice')[0]?.inputs).toEqual([
      { noticeId: 'NEW', layers: ['L1', 'L2', 'L3'], force: false, reason: 'schedule' },
      { noticeId: 'NEW_DOCUMENT', layers: ['L3'], force: false, reason: 'schedule' },
    ]);
    expect(result).toMatchObject({
      layers: 'L1,L2,L3',
      open: 4,
      queued: 2,
      settled: 1,
      exhausted: 1,
      scans: { transcriptions: 1, copies: 0 },
    });
    // The public scans those notices would read are queued in the same sweep.
    expect(scans.sweeps).toBe(1);
  });

  it('reads with L1 alone without a model key, and transcribes nothing', async () => {
    const { handler, jobs, scans } = setup(true, false);
    await handler.handle({ limit: 1, force: false }, context);
    expect(jobs.named('extract-notice')[0]?.inputs).toEqual([
      { noticeId: 'NEW', layers: ['L1'], force: false, reason: 'schedule' },
    ]);
    expect(scans.sweeps).toBe(0);
  });

  it('offers only the rule layer past a spend ceiling, so no queued job is skipped', async () => {
    const { handler, jobs, store, scans } = setup(true, true);
    store.ledger.settled = { todayUsd: 1, monthUsd: 60 };
    const result = await handler.handle({ limit: 25, force: false }, context);
    // A deeper pass already covers the rule layer; only the unread notice is
    // offered, at no cost. BROKEN failed its rule layer three times already.
    expect(jobs.named('extract-notice')[0]?.inputs).toEqual([
      { noticeId: 'NEW', layers: ['L1'], force: false, reason: 'schedule' },
    ]);
    expect(result).toMatchObject({ layers: 'L1', spendCap: 'monthly', scans: null });
    expect(scans.sweeps).toBe(0);
  });

  it('spends nothing when the focus group is unknown', async () => {
    const { handler, jobs } = setup(true, true, 'atlantis');
    await expect(handler.handle({ limit: 25, force: false }, context)).resolves.toMatchObject({
      skipped: 'unknown_focus_group',
    });
    expect(jobs.calls).toEqual([]);
  });
});
