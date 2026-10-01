import type { ExpressionNode } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { requirement, solo } from './__fixtures__/bids.js';
import { traceLines } from './explain.js';
import { datedFxRates } from './fx.js';
import { evaluateRequirement } from './requirement.js';

const TODAY = new Date('2026-09-29T09:00:00Z');
const QUOTES = {
  EUR: { unitsPerUsd: 0.92, date: '2026-09-28' },
  UZS: { unitsPerUsd: 12_650, date: '2026-09-29' },
  KZT: { unitsPerUsd: 480, date: '2026-09-01' },
};

const turnover = requirement({
  kind: 'scalar',
  key: 'annual_turnover_avg',
  op: '>=',
  value: { amount: 1_000_000, currency: 'USD' },
} satisfies ExpressionNode);

describe('datedFxRates', () => {
  const fx = datedFxRates(QUOTES, TODAY);

  it('crosses through the dollar and dates a rate by its older quote', () => {
    expect(fx.getRate('UZS', 'USD')).toBeCloseTo(1 / 12_650, 12);
    expect(fx.getRate('EUR', 'UZS')).toBeCloseTo(12_650 / 0.92, 6);
    expect(fx.rateDate?.('EUR', 'UZS')).toBe('2026-09-28');
    expect(fx.rateDate?.('UZS', 'USD')).toBe('2026-09-29');
  });

  it('knows a rate older than a week, and calls it stale', () => {
    expect(fx.getRate('KZT', 'USD')).not.toBeNull();
    expect([fx.isStale?.('KZT', 'USD'), fx.isStale?.('UZS', 'USD')]).toEqual([true, false]);
  });

  it('has no rate for a currency it was not given', () => {
    expect(fx.getRate('TMT', 'USD')).toBeNull();
  });
});

describe('a verdict through the rates', () => {
  const fx = datedFxRates(QUOTES, TODAY);

  it('converts soum at the Central Bank rate and keeps the rate date in the trace', () => {
    const bid = solo({ annual_turnover_avg: { amount: 15_000_000_000, currency: 'UZS' } });
    const result = evaluateRequirement(turnover, bid, { fx });
    expect(result.verdict).toBe('satisfied');
    expect(traceLines(result.trace).join('\n')).toContain('UZS→USD');
    expect(traceLines(result.trace).join('\n')).toContain('(2026-09-29)');
  });

  it('answers unknown with the reason when the only rate is stale', () => {
    const bid = solo({ annual_turnover_avg: { amount: 900_000_000, currency: 'KZT' } });
    expect(evaluateRequirement(turnover, bid, { fx })).toMatchObject({
      verdict: 'unknown',
      unknownReason: 'stale_rate',
    });
  });
});
