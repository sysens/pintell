import { DEFAULT_KEY_CATALOGUE, RequirementExtractor } from '@pintell/ai/extraction';
import type { ExpressionNode } from '@pintell/contracts';
import { canonical } from '@pintell/domain/text';
import { describe, expect, it } from 'vitest';

import {
  answer,
  EXPERIENCE_QUOTE,
  NOTICE_BODY,
  requirementRow,
  ScriptedClaude,
} from './__fixtures__/claude.js';
import { planCarryOver, type ReplacedRow } from './criterion-carry.js';
import { criterionIdOf } from './criterion-id.js';
import { runPipeline } from './pipeline.js';
import { buildRunWrite } from './run-write.js';

const now = new Date('2026-09-24T08:00:00.000Z');
const turnover = (amount: number, label?: string): ExpressionNode => ({
  kind: 'scalar',
  key: 'annual_turnover_avg',
  op: '>=',
  value: { amount, currency: 'USD' },
  ...(label === undefined ? {} : { label }),
});

describe('criterionIdOf', () => {
  it('is the same criterion however a layer labels it', () => {
    expect(criterionIdOf('OP-1', 'annual_turnover_avg', turnover(28_000_000, 'Turnover'))).toBe(
      criterionIdOf('OP-1', 'annual_turnover_avg', turnover(28_000_000)),
    );
  });

  it('is another criterion on another notice, or with another threshold', () => {
    const base = criterionIdOf('OP-1', 'annual_turnover_avg', turnover(28_000_000));
    expect(criterionIdOf('OP-2', 'annual_turnover_avg', turnover(28_000_000))).not.toBe(base);
    expect(criterionIdOf('OP-1', 'annual_turnover_avg', turnover(30_000_000))).not.toBe(base);
  });
});

describe('a re-read keeps the vendor answers and the operator reviews', () => {
  async function pass() {
    const claude = new ScriptedClaude(
      answer({ requirements: [requirementRow('general_experience_years', EXPERIENCE_QUOTE)] }),
    );
    const result = await runPipeline({
      layers: ['L1', 'L2'],
      noticeBody: canonical(NOTICE_BODY),
      documents: [],
      referenceYear: 2026,
      seedKeys: [],
      roleSlugs: [],
      keys: DEFAULT_KEY_CATALOGUE,
      extractor: new RequirementExtractor(claude),
    });
    return buildRunWrite(result, {
      noticeId: 'OP-1',
      target: { kind: 'public' },
      knownRoles: new Set(),
      finishedAt: now,
      stats: {},
      withSummary: false,
    });
  }

  it('gives every row of a second pass the criterion id of the first', async () => {
    const first = await pass();
    const second = await pass();
    const ids = (write: typeof first) => write.rows.requirements.map((row) => row.criterionId);
    expect(ids(second)).toEqual(ids(first));
    expect(new Set(ids(first)).size).toBe(3);
  });

  const stored = (fields: Partial<ReplacedRow>): ReplacedRow => ({
    criterionId: criterionIdOf('OP-1', 'annual_turnover_avg', turnover(28_000_000)),
    key: 'annual_turnover_avg',
    expression: turnover(28_000_000),
    reviewStatus: 'not_required',
    reviewedByUserId: null,
    reviewedAt: null,
    reviewNote: null,
    ...fields,
  });

  it('moves answers filed under a legacy row id to the criterion identity', () => {
    const plan = planCarryOver('OP-1', [
      stored({ criterionId: '0190c5a4-0000-7000-8000-000000000001' }),
      stored({}),
    ]);
    expect(plan.rekeys).toEqual([
      [
        '0190c5a4-0000-7000-8000-000000000001',
        criterionIdOf('OP-1', 'annual_turnover_avg', turnover(28_000_000)),
      ],
    ]);
  });

  it("carries an operator's approval or rejection, never a pending review", () => {
    const reviewedAt = new Date('2026-09-20T10:00:00.000Z');
    const rejected = stored({
      reviewStatus: 'rejected',
      reviewedByUserId: 'user-ops',
      reviewedAt,
      reviewNote: 'threshold is for lot 2',
    });
    const pending = stored({
      key: 'liquid_assets',
      expression: {
        kind: 'scalar',
        key: 'liquid_assets',
        op: '>=',
        value: { amount: 5_000_000, currency: 'USD' },
      },
      reviewStatus: 'pending',
    });
    const plan = planCarryOver('OP-1', [rejected, pending]);
    expect([...plan.decisions.values()]).toEqual([
      {
        reviewStatus: 'rejected',
        reviewedByUserId: 'user-ops',
        reviewedAt,
        reviewNote: 'threshold is for lot 2',
      },
    ]);
  });
});
