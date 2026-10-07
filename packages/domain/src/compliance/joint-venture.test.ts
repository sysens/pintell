import type { AppliesTo, ExpressionNode } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { jointVenture, member, rates, requirement, solo } from './__fixtures__/bids.js';
import { bidOf, leadMember } from './bid.js';
import { traceLines } from './explain.js';
import { missingInputs } from './missing-inputs.js';
import { evaluateRequirement } from './requirement.js';
import type { ScalarTrace } from './trace.js';

/** The qualification matrix the standard bidding documents publish, one column per mode. */
const alpha = member(
  'Alpha',
  { annual_turnover_avg: 8_000_000 },
  { contracts: [{ value: 6_000_000 }] },
  true,
);
const beta = member(
  'Beta',
  { annual_turnover_avg: 5_000_000 },
  { contracts: [{ value: 3_000_000 }] },
);
const jv = jointVenture(alpha, beta);

const turnoverAtLeast = (value: number, appliesTo: AppliesTo) =>
  requirement({ kind: 'scalar', key: 'annual_turnover_avg', op: '>=', value }, { appliesTo });

describe('joint-venture modes', () => {
  it('pools numeric scalars for all parties combined: 8M + 5M clears a 10M bar neither clears alone', () => {
    expect(evaluateRequirement(turnoverAtLeast(10_000_000, 'jv_combined'), jv).verdict).toBe(
      'satisfied',
    );
  });

  it('judges each party alone', () => {
    expect(evaluateRequirement(turnoverAtLeast(10_000_000, 'jv_each'), jv).verdict).toBe('failed');
  });

  it('needs a single qualifier for at least one party', () => {
    expect(evaluateRequirement(turnoverAtLeast(6_000_000, 'jv_at_least_one'), jv).verdict).toBe(
      'satisfied',
    );
  });

  it('never adds years: two firms of 4 and 3 years do not make 7 years of experience', () => {
    const older = member('Alpha', { general_experience_years: 4 }, {}, true);
    const younger = member('Beta', { general_experience_years: 3 });
    const yearsAtLeast = (value: number) =>
      requirement(
        { kind: 'scalar', key: 'general_experience_years', op: '>=', value },
        { appliesTo: 'jv_combined' },
      );
    const pair = jointVenture(older, younger);
    expect(evaluateRequirement(yearsAtLeast(5), pair).verdict).toBe('failed');
    expect(evaluateRequirement(yearsAtLeast(4), pair).verdict).toBe('satisfied');
  });

  it('pools collections too', () => {
    const node: ExpressionNode = { kind: 'count', entity: 'contracts', op: '>=', value: 2 };
    expect(evaluateRequirement(requirement(node, { appliesTo: 'jv_combined' }), jv).verdict).toBe(
      'satisfied',
    );
  });

  it('does not pool values that cannot be summed — there is no combined answer to "do you hold ISO 9001"', () => {
    const bid = jointVenture(member('A', { iso_9001: true }), member('B', { iso_9001: false }));
    const node: ExpressionNode = { kind: 'scalar', key: 'iso_9001', op: '==', value: true };
    const result = evaluateRequirement(requirement(node, { appliesTo: 'jv_combined' }), bid);
    expect(result.verdict).toBe('unknown');
    expect(
      result.trace.kind === 'requirement' && (result.trace.children[0] as ScalarTrace).combinable,
    ).toBe(false);
    expect(missingInputs(result.trace)).toEqual([]);
  });

  it('reduces every mode to one evaluation for a single bidder', () => {
    const modes: AppliesTo[] = ['single', 'jv_combined', 'jv_each', 'jv_at_least_one'];
    const verdicts = modes.map((mode) =>
      evaluateRequirement(
        turnoverAtLeast(10_000_000, mode),
        solo({ annual_turnover_avg: 8_000_000 }),
      ),
    );
    expect(new Set(verdicts.map((result) => result.verdict))).toEqual(new Set(['failed']));
    expect(
      verdicts.every(
        (result) => result.trace.kind === 'requirement' && result.trace.mode === 'single',
      ),
    ).toBe(true);
  });

  it('names each member in the trace', () => {
    const text = traceLines(
      evaluateRequirement(turnoverAtLeast(10_000_000, 'jv_each'), jv).trace,
    ).join('\n');
    expect(text).toContain('Alpha');
    expect(text).toContain('Beta');
    expect(text).toContain('each party');
  });

  it('reads a single-entity requirement against the designated lead', () => {
    const bid = jointVenture(beta, alpha);
    expect(leadMember(bid)?.name).toBe('Alpha');
    expect(evaluateRequirement(turnoverAtLeast(7_000_000, 'single'), bid).verdict).toBe(
      'satisfied',
    );
  });

  it('refuses an empty bid as a programming error', () => {
    expect(() => bidOf([])).toThrow(RangeError);
  });
});

describe('partial joint-venture declarations', () => {
  const silent = member('Gamma');

  it('keeps a pooled shortfall unknown while a member has not declared — they may carry it', () => {
    const bid = jointVenture(alpha, silent);
    const result = evaluateRequirement(turnoverAtLeast(10_000_000, 'jv_combined'), bid);
    expect(result.verdict).toBe('unknown');
    expect(result.unknownReason).toBe('missing_value');
    expect(missingInputs(result.trace)).toEqual([
      { kind: 'scalar', key: 'annual_turnover_avg', label: undefined, unit: undefined, member: 1 },
    ]);
  });

  it('still satisfies a pooled threshold the declared members already clear', () => {
    const bid = jointVenture(alpha, beta, silent);
    expect(evaluateRequirement(turnoverAtLeast(12_000_000, 'jv_combined'), bid).verdict).toBe(
      'satisfied',
    );
  });

  it('keeps a pooled count short while a member has declared no records', () => {
    const node: ExpressionNode = { kind: 'count', entity: 'contracts', op: '>=', value: 3 };
    const result = evaluateRequirement(
      requirement(node, { appliesTo: 'jv_combined' }),
      jointVenture(alpha, beta, silent),
    );
    expect(result.verdict).toBe('unknown');
    expect(result.unknownReason).toBe('missing_records');
    expect(missingInputs(result.trace)).toEqual([
      { kind: 'collection', entity: 'contracts', label: undefined, member: 2 },
    ]);
  });

  it('names which member each missing input belongs to under jv_each', () => {
    const result = evaluateRequirement(
      turnoverAtLeast(1_000_000, 'jv_each'),
      jointVenture(alpha, silent),
    );
    expect(result.verdict).toBe('unknown');
    expect(missingInputs(result.trace).map((input) => input.member)).toEqual([1]);
  });
});

describe('joint-venture money', () => {
  const usd = (amount: number) => ({ amount, currency: 'USD' });

  it('sums money per currency in integer minor units, so pooled figures have no float drift', () => {
    const bid = jointVenture(
      member('A', { liquid_assets: usd(0.1) }),
      member('B', { liquid_assets: usd(0.2) }),
    );
    const node: ExpressionNode = {
      kind: 'scalar',
      key: 'liquid_assets',
      op: '==',
      value: usd(0.3),
    };
    const result = evaluateRequirement(requirement(node, { appliesTo: 'jv_combined' }), bid);
    expect(result.verdict).toBe('satisfied');
    const declared =
      result.trace.kind === 'requirement'
        ? (result.trace.children[0] as ScalarTrace).declared
        : null;
    expect(declared).toEqual({ kind: 'combined', unitless: null, money: [usd(0.3)] });
  });

  it('converts each currency of a pooled figure into the threshold currency', () => {
    const bid = jointVenture(
      member('A', { annual_turnover_avg: usd(6_000_000) }),
      member('B', { annual_turnover_avg: { amount: 4_000_000, currency: 'EUR' } }),
    );
    const node: ExpressionNode = {
      kind: 'scalar',
      key: 'annual_turnover_avg',
      op: '>=',
      value: usd(10_000_000),
    };
    const combined = requirement(node, { appliesTo: 'jv_combined' });
    expect(evaluateRequirement(combined, bid).verdict).toBe('unknown');
    const converted = evaluateRequirement(combined, bid, { fx: rates({ 'EUR>USD': 1.1 }) });
    expect(converted.verdict).toBe('satisfied');
    const trace =
      converted.trace.kind === 'requirement' ? (converted.trace.children[0] as ScalarTrace) : null;
    expect(trace?.conversions).toEqual([{ from: 'EUR', to: 'USD', rate: 1.1, date: null }]);
  });

  it('will not pool a plain number with money', () => {
    const bid = jointVenture(
      member('A', { annual_turnover_avg: 6_000_000 }),
      member('B', { annual_turnover_avg: usd(6_000_000) }),
    );
    const node: ExpressionNode = {
      kind: 'scalar',
      key: 'annual_turnover_avg',
      op: '>=',
      value: usd(10_000_000),
    };
    const result = evaluateRequirement(requirement(node, { appliesTo: 'jv_combined' }), bid);
    expect([result.verdict, result.unknownReason]).toEqual(['unknown', 'currency_mismatch']);
  });
});
