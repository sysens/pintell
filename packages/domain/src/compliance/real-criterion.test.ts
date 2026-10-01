import type { ExpressionNode, ProfileRecord } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { jointVenture, member, requirement, solo } from './__fixtures__/bids.js';
import { assess } from './assessment.js';
import { missingInputs } from './missing-inputs.js';
import { assessmentPayload, requirementPayload } from './reporting.js';
import { evaluateRequirement } from './requirement.js';

/**
 * One World Bank criterion, end to end — from Section III of the standard
 * bidding document for works:
 *
 *   Participation as contractor or JV member in at least 2 contracts within
 *   the last 5 years, each with a value of at least US$5,000,000, that have
 *   been successfully completed — All Parties Combined.
 *
 * Stored as `similar_contracts_count >= 2` it would lose the value floor, the
 * window, the completion condition and the JV column.
 */
const SIMILAR: ExpressionNode = {
  kind: 'count',
  entity: 'contracts',
  op: '>=',
  value: 2,
  label: 'Similar contracts',
  where: [
    { field: 'value', op: '>=', value: { amount: 5_000_000, currency: 'USD' } },
    { field: 'completed_year', op: '>=', value: 2021 },
    { field: 'successfully_completed', op: '==', value: true },
  ],
};
const criterion = requirement(SIMILAR, {
  key: 'similar_contracts_count',
  appliesTo: 'jv_combined',
});
const usd = (amount: number) => ({ amount, currency: 'USD' });
const contract = (value: number, year: number, completed?: boolean): ProfileRecord => ({
  value: usd(value),
  completed_year: year,
  ...(completed === undefined ? {} : { successfully_completed: completed }),
});

describe('a real qualification criterion', () => {
  it('passes a joint venture that qualifies only combined', () => {
    const bid = jointVenture(
      member('Alpha', {}, { contracts: [contract(6_000_000, 2024, true)] }, true),
      member('Beta', {}, { contracts: [contract(9_000_000, 2023, true)] }),
    );
    expect(evaluateRequirement(criterion, bid).verdict).toBe('satisfied');
  });

  it('does not count contracts that are too old or below the value floor', () => {
    const old = solo(
      {},
      { contracts: [contract(6_000_000, 2024, true), contract(9_000_000, 2015, true)] },
    );
    const small = solo(
      {},
      { contracts: [contract(6_000_000, 2024, true), contract(900_000, 2024, true)] },
    );
    expect(evaluateRequirement(criterion, old).verdict).toBe('failed');
    expect(evaluateRequirement(criterion, small).verdict).toBe('failed');
  });

  it('asks for an undeclared completion status instead of turning the bidder away', () => {
    const bid = solo(
      {},
      { contracts: [contract(6_000_000, 2024, true), contract(9_000_000, 2023)] },
    );
    const result = evaluateRequirement(criterion, bid);
    expect(result.verdict).toBe('unknown');
    expect(missingInputs(result.trace)).toEqual([
      {
        kind: 'record_field',
        entity: 'contracts',
        field: 'successfully_completed',
        label: 'Similar contracts',
        member: undefined,
      },
    ]);
  });

  it('asks only for fields blank on an undecided record, not on records that already fail', () => {
    const bid = solo({}, { contracts: [contract(6_000_000, 2024, true), { value: usd(100) }] });
    expect(missingInputs(evaluateRequirement(criterion, bid).trace)).toEqual([]);
  });
});

describe('missing inputs', () => {
  it('asks for an undeclared collection, which is not the same as declaring none', () => {
    const result = evaluateRequirement(criterion, solo());
    expect(missingInputs(result.trace)).toEqual([
      { kind: 'collection', entity: 'contracts', label: 'Similar contracts', member: undefined },
    ]);
  });

  it('walks every unknown arm of a disjunction, once each', () => {
    const node: ExpressionNode = {
      kind: 'any',
      children: [
        { kind: 'scalar', key: 'liquid_assets', op: '>=', value: usd(1) },
        {
          kind: 'all',
          children: [
            { kind: 'scalar', key: 'liquid_assets', op: '>=', value: usd(1) },
            { kind: 'scalar', key: 'credit_line', op: '>=', value: usd(1) },
          ],
        },
      ],
    };
    const inputs = missingInputs(evaluateRequirement(requirement(node), solo()).trace);
    expect(inputs.map((input) => (input.kind === 'scalar' ? input.key : input.kind))).toEqual([
      'liquid_assets',
      'credit_line',
    ]);
  });

  it('lists nothing for a settled verdict', () => {
    const failed = assess([criterion], solo({}, { contracts: [] }));
    const [entry] = failed.results;
    expect(entry && requirementPayload(entry).missing).toEqual([]);
  });
});

describe('assessment payload', () => {
  it('carries the verdict, the working and what is missing, with nothing coerced', () => {
    const turnover = requirement(
      { kind: 'scalar', key: 'annual_turnover_avg', op: '>=', value: usd(10_000_000) },
      { importance: 'high' },
    );
    const payload = assessmentPayload(assess([turnover, criterion], solo()), solo(), {
      notFound: 1,
      valueMismatch: 0,
      superseded: 2,
      unparsable: 0,
    });
    expect(payload.status).toBe('incomplete');
    expect(payload.hardEligibilityPass).toBeNull();
    expect(payload.counts).toEqual({
      total: 2,
      satisfied: 0,
      failed: 0,
      unknown: 2,
      blockers: 0,
      notApplicable: 0,
      awaitingReview: 0,
      selfDeclared: 0,
      conflicts: 0,
    });
    expect(payload.selfDeclared).toBe(false);
    expect(payload.isJointVenture).toBe(false);
    expect(payload.excluded).toEqual({
      notFound: 1,
      valueMismatch: 0,
      superseded: 2,
      unparsable: 0,
    });
    const [first] = payload.requirements;
    expect(first).toMatchObject({
      id: turnover.id,
      key: 'annual_turnover_avg',
      verdict: 'unknown',
      unknownReason: 'missing_value',
      decidedBy: 'engine',
      declared: null,
      engineVerdict: 'unknown',
      conflict: false,
      standing: 'counted',
      notApplicableReason: null,
      importance: 'high',
    });
    expect(first?.missing).toEqual([
      {
        kind: 'scalar',
        key: 'annual_turnover_avg',
        label: undefined,
        unit: undefined,
        member: undefined,
      },
    ]);
    expect(payload.requirements[1]?.importance).toBeNull();
  });

  it('is plain JSON — no bigint or class instance reaches the API', () => {
    const bid = jointVenture(member('A', { t: usd(1) }), member('B', { t: usd(2) }));
    const node: ExpressionNode = { kind: 'scalar', key: 't', op: '>=', value: usd(2) };
    const payload = assessmentPayload(
      assess([requirement(node, { appliesTo: 'jv_combined' })], bid),
      bid,
    );
    // JSON.stringify throws on a bigint, so this is the property that matters.
    expect(() => JSON.stringify(payload)).not.toThrow();
    expect(payload.requirements[0]?.verdict).toBe('satisfied');
  });
});
