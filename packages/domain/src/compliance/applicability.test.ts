import type { ExpressionNode } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { requirement, solo } from './__fixtures__/bids.js';
import { notApplicableReason } from './applicability.js';
import { assess } from './assessment.js';

const usd = (amount: number) => ({ amount, currency: 'USD' });
const turnover = requirement(
  { kind: 'scalar', key: 'annual_turnover_avg', op: '>=', value: usd(1_000_000) },
  { key: 'annual_turnover_avg' },
);
const experience = requirement(
  { kind: 'scalar', key: 'general_experience_years', op: '>=', value: 10 },
  { key: 'general_experience_years' },
);
const jointVentureRule = requirement(
  { kind: 'count', entity: 'contracts', op: '>=', value: 2 } satisfies ExpressionNode,
  { key: 'similar_contracts_count', appliesTo: 'jv_each' },
);
const degree = requirement(
  { kind: 'scalar', key: 'academic_degree_level', op: '>=', value: 2 },
  { key: 'academic_degree' },
);

describe('notApplicableReason', () => {
  const soleExpert = { audience: 'individual', bidderKind: 'individual' } as const;

  it("exempts a sole expert from a firm's finances and joint-venture rules", () => {
    expect(notApplicableReason(turnover, soleExpert)).toBe('firm_only');
    expect(notApplicableReason(jointVentureRule, soleExpert)).toBe('firm_only');
    expect(notApplicableReason(experience, soleExpert)).toBeNull();
  });

  it("exempts a firm from a degree read as the bidder's own value", () => {
    expect(notApplicableReason(degree, { audience: 'firm', bidderKind: 'firm' })).toBe(
      'individual_only',
    );
  });

  it('exempts nobody when either side is unknown, or when they disagree', () => {
    expect(notApplicableReason(turnover, { audience: null, bidderKind: 'individual' })).toBeNull();
    expect(notApplicableReason(turnover, { audience: 'individual', bidderKind: null })).toBeNull();
    expect(
      notApplicableReason(turnover, { audience: 'firm', bidderKind: 'individual' }),
    ).toBeNull();
    expect(notApplicableReason(turnover, null)).toBeNull();
  });
});

describe('an individual consultant assessed', () => {
  it('shows a firm-only criterion without counting it', () => {
    const result = assess([turnover, experience], solo({ general_experience_years: 12 }), {
      bidder: { audience: 'individual', bidderKind: 'individual' },
    });
    expect(result.results.map((entry) => entry.standing)).toEqual(['not_applicable', 'counted']);
    expect(result.results[0]?.notApplicableReason).toBe('firm_only');
    expect([result.status, result.score.counts.total, result.coverage]).toEqual(['eligible', 1, 1]);
  });

  it('holds a row awaiting review out of the verdict', () => {
    const pending = { ...turnover, awaitingReview: true };
    const result = assess([pending, experience], solo({ general_experience_years: 12 }));
    expect(result.results[0]?.standing).toBe('awaiting_review');
    expect([result.status, result.blockers, result.unknowns]).toEqual(['eligible', [], []]);
  });
});
