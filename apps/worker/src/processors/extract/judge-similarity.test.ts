import { SimilarityJudge } from '@pintell/ai';
import {
  type RecordFilter,
  SIMILARITY_DAILY_LIMIT,
  type VendorCapability,
} from '@pintell/contracts';
import { similarityKey } from '@pintell/domain/compliance';
import { describe, expect, it } from 'vitest';

import { FixedClock, RecordingJobProducer, testContext } from '../../testing/fakes.js';
import { answer, ScriptedClaude } from './__fixtures__/claude.js';
import { MemorySpendLedger } from './__fixtures__/memory-spend-ledger.js';
import { describeRecord, JudgeSimilarityHandler } from './judge-similarity.handler.js';
import {
  type JudgeableCriterion,
  type JudgementWrite,
  SimilarityStore,
} from './similarity-store.js';
import { SpendGuard } from './spend-cap.js';

const now = new Date('2026-10-06T09:00:00.000Z');
const context = testContext({ queue: 'extract', name: 'judge-similarity' });
const usd = (amount: number) => ({ amount, currency: 'USD' });

const piu = {
  title: 'PIU support, Samarkand water supply',
  services: ['piu_support'],
  consulting_value: usd(6_500_000),
  evidence_ids: ['d1'],
};
const profile: VendorCapability = { scalars: {}, collections: { contracts: [piu] } };
const where: RecordFilter[] = [
  { field: 'services', op: '==', value: 'project_management' },
  { field: 'consulting_value', op: '>=', value: usd(5_000_000) },
];
const piuKey = similarityKey(where, piu);
const criterion: JudgeableCriterion = {
  criterionId: 'crit-pm',
  label: 'Project management experience in water supply',
  evidenceQuote: 'At least one project management assignment in water supply.',
  expression: {
    kind: 'exists',
    entity: 'contracts',
    where,
  },
};

class MemorySimilarity extends SimilarityStore {
  saved: JudgementWrite[] = [];
  done = new Set<string>();
  judgedToday = 0;
  criteria(): Promise<JudgeableCriterion[]> {
    return Promise.resolve([criterion]);
  }
  capability(): Promise<VendorCapability | null> {
    return Promise.resolve(profile);
  }
  publishedOn(): Promise<string | null> {
    return Promise.resolve('2026-09-20');
  }
  judged(): Promise<Set<string>> {
    return Promise.resolve(this.done);
  }
  criteriaJudgedSince(): Promise<number> {
    return Promise.resolve(this.judgedToday);
  }
  save(rows: readonly JudgementWrite[]): Promise<void> {
    this.saved.push(...rows);
    return Promise.resolve();
  }
}

function reply(similar: boolean) {
  const payload = {
    judgements: [{ id: piuKey, similar, reason: 'A PIU manages the project.' }],
  };
  return {
    ...answer(),
    content: [{ type: 'text' as const, text: JSON.stringify(payload), citations: null }],
  };
}

function setup(claude: ScriptedClaude, spentToday = 0) {
  const store = new MemorySimilarity();
  const ledger = new MemorySpendLedger();
  ledger.settled = { todayUsd: spentToday, monthUsd: spentToday };
  const jobs = new RecordingJobProducer();
  const clock = new FixedClock(now);
  const handler = new JudgeSimilarityHandler(
    store,
    new SimilarityJudge(claude),
    new SpendGuard(ledger, { dailyUsd: 5, monthlyUsd: 50 }, 'claude-opus-5', clock),
    jobs,
    clock,
  );
  return { store, jobs, handler, ledger };
}

const payload = { organizationId: 'org_1', noticeId: 'OP-1' };

describe('JudgeSimilarityHandler', () => {
  it('asks once per open criterion, stores the answer and recomputes the scores', async () => {
    const { store, jobs, handler } = setup(new ScriptedClaude(reply(true)));
    await expect(handler.handle(payload, context)).resolves.toEqual({
      judged: 1,
      similar: 1,
      failures: 0,
    });
    expect(store.saved[0]).toMatchObject({ criterionId: 'crit-pm', similar: true });
    expect(jobs.calls.map((call) => call.name)).toEqual(['recompute-scores']);
  });

  it('never asks again about a record it judged, nor past the daily allowance', async () => {
    const { store, handler } = setup(new ScriptedClaude());
    store.done.add(`crit-pm|${piuKey}`);
    await expect(handler.handle(payload, context)).resolves.toMatchObject({ judged: 0 });
    const tired = setup(new ScriptedClaude());
    tired.store.judgedToday = SIMILARITY_DAILY_LIMIT;
    await expect(tired.handler.handle(payload, context)).resolves.toMatchObject({ judged: 0 });
  });

  it('spends nothing once the AI spend ceiling is reached', async () => {
    const { handler } = setup(new ScriptedClaude(), 5);
    await expect(handler.handle(payload, context)).resolves.toEqual({
      skipped: 'the AI spend ceiling is reached',
    });
  });

  it('holds each call against the ceiling and drops the hold when the job ends', async () => {
    const { handler, ledger } = setup(new ScriptedClaude(reply(true)));
    await handler.handle(payload, context);
    // One judgement: its prompt and its 3 000-token answer budget at Opus 5's rates.
    expect(ledger.asked).toHaveLength(1);
    expect(ledger.asked[0]).toBeGreaterThan(0.12);
    // The recorder books the call in `ai_calls`; the hold must not count it twice.
    expect(ledger.holds.size).toBe(0);
  });

  it('shows the model a project’s subject, never its amounts', () => {
    expect(describeRecord(piu)).toEqual({
      title: 'PIU support, Samarkand water supply',
      services: 'piu_support',
    });
  });
});
