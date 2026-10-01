import { MATCH_DIMENSIONS, MATCH_REASON_CODES } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  CONTRACTOR,
  EMPTY_CAPABILITY,
  ROAD_TENDER,
  STRONG_CAPABILITY,
  input,
} from './__fixtures__/inputs.js';
import { scoreMatch } from './score.js';
import type { MatchReason } from './types.js';
import { MATCH_WEIGHTS, MAX_SCORE_WHEN_GATED } from './weights.js';

const codes = (reasons: readonly MatchReason[]): string[] => reasons.map((reason) => reason.code);
const AS_OF = new Date('2026-09-24T00:00:00Z');

describe('weights', () => {
  it('sum to one across the four dimensions', () => {
    const total = MATCH_DIMENSIONS.reduce((sum, dimension) => sum + MATCH_WEIGHTS[dimension], 0);
    expect(total).toBeCloseTo(1, 10);
  });
});

describe('scoreMatch', () => {
  it('scores a vendor that meets everything at 100 and explains why', () => {
    const result = scoreMatch(
      input({ asOf: AS_OF, assessment: { status: 'eligible', score: 0.9, ceiling: 1 } }),
    );
    expect(result.score).toBe(100);
    expect(result.hardEligibilityPass).toBe(true);
    expect(result.coverage).toBe(1);
    expect(codes(result.reasons)).toEqual([
      'eligibility_passed',
      'sector_match',
      'experience_contracts_met',
      'experience_years_met',
      'financial_turnover_met',
      'geography_country_match',
    ]);
    expect(result.reasons[0]).toEqual({
      code: 'eligibility_passed',
      params: { score: 90, ceiling: 100 },
    });
  });

  it('reports each dimension with its weight and an integer score', () => {
    const result = scoreMatch(
      input({ organization: { ...CONTRACTOR, countries: ['Kazakhstan'] } }),
    );
    for (const dimension of MATCH_DIMENSIONS) {
      const entry = result.breakdown[dimension];
      expect(entry.weight).toBe(MATCH_WEIGHTS[dimension]);
      expect(entry.score === null || Number.isInteger(entry.score)).toBe(true);
    }
    // Registered in Kazakhstan, but has completed a contract in Uzbekistan.
    expect(result.breakdown.geography.score).toBe(80);
    // 0.35*100 + 0.30*100 + 0.20*100 + 0.15*80 = 97
    expect(result.score).toBe(97);
  });

  it('drops an unconvertible financial dimension from the mean instead of scoring it zero', () => {
    const eurTurnover = {
      ...STRONG_CAPABILITY,
      scalars: {
        ...STRONG_CAPABILITY.scalars,
        annual_turnover_avg: { amount: 1, currency: 'EUR' },
      },
    };
    const result = scoreMatch(input({ capability: eurTurnover }));
    expect(result.breakdown.financial).toEqual({
      score: null,
      weight: 0.2,
      reasons: [{ code: 'financial_currency_mismatch', params: { from: 'EUR', to: 'USD' } }],
    });
    expect(result.score).toBe(100);
    expect(result.coverage).toBe(0.8);
    expect(codes(result.reasons).at(-1)).toBe('financial_currency_mismatch');
  });

  it('caps a blocked vendor and says so first', () => {
    const result = scoreMatch(
      input({ assessment: { status: 'blocked', score: 0.6, ceiling: 0.6 } }),
    );
    expect(result.hardEligibilityPass).toBe(false);
    expect(result.score).toBe(MAX_SCORE_WHEN_GATED);
    expect(result.reasons[0]?.code).toBe('eligibility_failed');
    // The breakdown stays readable: a joint venture may still carry the bid.
    expect(result.breakdown.sector.score).toBe(100);
  });

  it('never reads an unfinished assessment as a failure', () => {
    const incomplete = scoreMatch(
      input({ assessment: { status: 'incomplete', score: 0.4, ceiling: 1 } }),
    );
    expect(incomplete.hardEligibilityPass).toBeNull();
    expect(incomplete.score).toBe(100);
    const unrated = scoreMatch(input({ assessment: { status: 'unrated', score: 0, ceiling: 0 } }));
    expect(unrated.hardEligibilityPass).toBeNull();
    expect(unrated.reasons[0]).toEqual({ code: 'no_requirements', params: {} });
  });

  it('places an unknown eligibility after what was measured', () => {
    const result = scoreMatch(input({ assessment: null }));
    expect(result.hardEligibilityPass).toBeNull();
    const ordered = codes(result.reasons);
    expect(ordered[0]).toBe('sector_match');
    expect(ordered).toContain('eligibility_unknown');
    expect(ordered.indexOf('eligibility_unknown')).toBeGreaterThan(
      ordered.indexOf('geography_country_match'),
    );
  });

  it('scores nothing, and lists what is missing, when nothing is known', () => {
    const result = scoreMatch(
      input({
        tender: { ...ROAD_TENDER, category: 'unknown', countries: [], estimatedValue: null },
        organization: { sectors: [], countries: [], kind: 'firm' },
        capability: EMPTY_CAPABILITY,
      }),
    );
    expect(result.score).toBe(0);
    expect(result.coverage).toBe(0);
    expect(Object.values(result.breakdown).every((entry) => entry.score === null)).toBe(true);
    expect(new Set(codes(result.reasons))).toEqual(
      new Set([
        'sector_unknown',
        'experience_unknown',
        'geography_unknown',
        'financial_unknown',
        'eligibility_unknown',
      ]),
    );
  });

  it('scores on what is known alone, and reports how little that is', () => {
    const result = scoreMatch(
      input({
        tender: { ...ROAD_TENDER, category: 'unknown', estimatedValue: null },
        organization: { sectors: [], countries: ['Uzbekistan'], kind: 'firm' },
        capability: EMPTY_CAPABILITY,
      }),
    );
    expect(result.score).toBe(100);
    expect(result.coverage).toBe(0.15);
  });

  it('caps a vendor of the wrong audience without touching hard eligibility', () => {
    const result = scoreMatch(
      input({
        tender: {
          ...ROAD_TENDER,
          category: 'consulting',
          subcategory: 'audit',
          audience: 'individual',
        },
        organization: { sectors: ['consulting'], countries: ['Uzbekistan'], kind: 'firm' },
        assessment: { status: 'eligible', score: 1, ceiling: 1 },
      }),
    );
    expect(result.score).toBeLessThanOrEqual(MAX_SCORE_WHEN_GATED);
    expect(result.hardEligibilityPass).toBe(true);
    expect(result.breakdown.sector.reasons[0]).toEqual({
      code: 'sector_mismatch',
      params: { basis: 'audience', audience: 'individual' },
    });
  });

  it('blends the semantic similarity into the sector dimension', () => {
    const plain = scoreMatch(input({ organization: { ...CONTRACTOR, sectors: ['supply'] } }));
    const similar = scoreMatch(
      input({ organization: { ...CONTRACTOR, sectors: ['supply'] }, semanticSimilarity: 0.85 }),
    );
    expect(plain.breakdown.sector.score).toBe(50);
    expect(similar.breakdown.sector.score).toBe(65);
    expect(similar.score).toBeGreaterThan(plain.score);
  });

  it('only ever emits contract reason codes and integer scores in range', () => {
    const allowed = new Set<string>(MATCH_REASON_CODES);
    const variants = [
      input(),
      input({ capability: EMPTY_CAPABILITY }),
      input({ semanticSimilarity: 0.2, assessment: { status: 'blocked', score: 0, ceiling: 0 } }),
      input({ tender: { ...ROAD_TENDER, estimatedValue: { amount: 1, currency: 'USD' } } }),
      input({ tender: { ...ROAD_TENDER, category: 'other' }, semanticSimilarity: 0.99 }),
    ];
    for (const variant of variants) {
      const result = scoreMatch(variant);
      expect(Number.isInteger(result.score)).toBe(true);
      expect(result.score).toBeGreaterThanOrEqual(0);
      expect(result.score).toBeLessThanOrEqual(100);
      expect(result.reasons.every((reason) => allowed.has(reason.code))).toBe(true);
    }
  });
});
