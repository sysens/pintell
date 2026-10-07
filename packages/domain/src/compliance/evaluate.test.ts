import type { ExpressionNode, ProfileRecord, ScalarNode } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { capability, solo } from './__fixtures__/bids.js';
import { memberSubject, type Bid } from './bid.js';
import { evaluateNode } from './evaluate.js';
import { kleeneAnd, kleeneNot, kleeneOr } from './kleene.js';
import { NO_FX } from './requirement.js';
import type { CountTrace, ScalarTrace, TraceNode } from './trace.js';

function evaluate(node: ExpressionNode, bid: Bid): TraceNode {
  return evaluateNode(node, memberSubject(bid, 0, false), NO_FX);
}

const scalar = (key: string, op: ScalarNode['op'], value: ScalarNode['value']): ScalarNode => ({
  kind: 'scalar',
  key,
  op,
  value,
});

const turnover = scalar('annual_turnover_avg', '>=', 10_000_000);

describe('scalar', () => {
  it('passes a declared value above the threshold and fails one below', () => {
    expect(evaluate(turnover, solo({ annual_turnover_avg: 12_000_000 })).verdict).toBe('satisfied');
    expect(evaluate(turnover, solo({ annual_turnover_avg: 8_000_000 })).verdict).toBe('failed');
  });

  it('reads an undeclared value as unknown, never failed — the rule the engine is built on', () => {
    const trace = evaluate(turnover, solo()) as ScalarTrace;
    expect(trace.verdict).toBe('unknown');
    expect(trace.unknownReason).toBe('missing_value');
    expect(trace.declared).toBeNull();
    expect(trace.key).toBe('annual_turnover_avg');
  });

  it('reads an explicit null or a blank string as undeclared', () => {
    expect(evaluate(turnover, solo({ annual_turnover_avg: null })).verdict).toBe('unknown');
    expect(evaluate(turnover, solo({ annual_turnover_avg: '   ' })).verdict).toBe('unknown');
  });

  it('compares numbers written as grouped strings, as forms and spreadsheets send them', () => {
    expect(evaluate(turnover, solo({ annual_turnover_avg: '12,000,000' })).verdict).toBe(
      'satisfied',
    );
    expect(evaluate(turnover, solo({ annual_turnover_avg: '12 000 000' })).verdict).toBe(
      'satisfied',
    );
  });

  it('refuses an ambiguous decimal comma rather than reading "1,5" as fifteen', () => {
    const trace = evaluate(scalar('ratio', '>=', 10), solo({ ratio: '1,5' }));
    expect(trace.verdict).toBe('unknown');
    expect(trace.unknownReason).toBeUndefined();
  });

  it('never turns a boolean into a number', () => {
    const bid = solo({ iso_9001: true });
    expect(evaluate(scalar('iso_9001', '==', true), bid).verdict).toBe('satisfied');
    expect(evaluate(scalar('iso_9001', '>=', 1), bid).verdict).toBe('unknown');
  });

  it('orders ISO dates but never text', () => {
    expect(
      evaluate(
        scalar('licence_valid_until', '>=', '2026-08-10'),
        solo({ licence_valid_until: '2027-01-01' }),
      ).verdict,
    ).toBe('satisfied');
    expect(evaluate(scalar('grade', '>=', 'A'), solo({ grade: 'B' })).verdict).toBe('unknown');
  });

  it('compares text for equality regardless of case and spacing', () => {
    const node = scalar('certificate', '==', 'ISO 9001');
    expect(evaluate(node, solo({ certificate: '  iso   9001 ' })).verdict).toBe('satisfied');
    expect(evaluate(node, solo({ certificate: 'ISO 14001' })).verdict).toBe('failed');
  });

  it('never reads an inherited property as a declaration', () => {
    expect(evaluate(scalar('constructor', '==', true), solo()).unknownReason).toBe('missing_value');
  });
});

const contracts: ProfileRecord[] = [
  { value: 6_000_000, completed: true, year: 2024 },
  { value: 7_500_000, completed: true, year: 2023 },
  { value: 2_000_000, completed: true, year: 2024 },
];

function count(
  value: number,
  where: { field: string; value: number | boolean }[] = [],
): ExpressionNode {
  return {
    kind: 'count',
    entity: 'contracts',
    op: '>=',
    value,
    where: where.map((filter) => ({
      ...filter,
      op: typeof filter.value === 'boolean' ? '==' : '>=',
    })),
  };
}

describe('count and exists', () => {
  it('counts only the records matching every filter', () => {
    const node = count(2, [
      { field: 'value', value: 5_000_000 },
      { field: 'completed', value: true },
    ]);
    const trace = evaluate(node, solo({}, { contracts })) as CountTrace;
    expect(trace.verdict).toBe('satisfied');
    expect(trace.matched).toBe(2);
    expect(trace.records).toBe(3);
  });

  it('fails when too few match', () => {
    expect(
      evaluate(count(3, [{ field: 'value', value: 5_000_000 }]), solo({}, { contracts })).verdict,
    ).toBe('failed');
  });

  it('reads an undeclared collection as unknown', () => {
    const trace = evaluate(count(1), solo());
    expect(trace.verdict).toBe('unknown');
    expect(trace.unknownReason).toBe('missing_records');
  });

  it('reads a declared empty collection as a real failure — "I have none" is an answer', () => {
    expect(evaluate(count(1), solo({}, { contracts: [] })).verdict).toBe('failed');
  });

  it('makes a shortfall with unreadable records unknown: the blank field might have qualified them', () => {
    const bid = solo({}, { contracts: [{ value: 6_000_000 }, { completed: true }] });
    const trace = evaluate(count(2, [{ field: 'value', value: 5_000_000 }]), bid) as CountTrace;
    expect(trace.verdict).toBe('unknown');
    expect(trace.unknownReason).toBe('missing_record_fields');
    expect(trace.incomplete).toBe(1);
    expect(trace.missingFields).toEqual(['value']);
  });

  it('does not let incomplete records rescue or spoil a count the matches already settle', () => {
    const bid = solo(
      {},
      { contracts: [{ value: 6_000_000 }, { value: 9_000_000 }, { completed: true }] },
    );
    expect(evaluate(count(2, [{ field: 'value', value: 5_000_000 }]), bid).verdict).toBe(
      'satisfied',
    );
  });

  it('keeps an upper bound undecided while undecided records could exceed it', () => {
    const node: ExpressionNode = {
      kind: 'count',
      entity: 'litigation',
      op: '<=',
      value: 1,
      where: [{ field: 'pending', op: '==', value: true }],
    };
    const bid = solo({}, { litigation: [{ pending: true }, {}, {}] });
    expect(evaluate(node, bid).verdict).toBe('unknown');
  });

  it('counts every record when there are no filters, and treats exists as count >= 1', () => {
    expect(evaluate(count(3), solo({}, { contracts })).verdict).toBe('satisfied');
    const exists: ExpressionNode = {
      kind: 'exists',
      entity: 'contracts',
      where: [{ field: 'value', op: '>=', value: 7_000_000 }],
    };
    const trace = evaluate(exists, solo({}, { contracts })) as CountTrace;
    expect(trace.verdict).toBe('satisfied');
    expect([trace.kind, trace.op, trace.required]).toEqual(['exists', '>=', 1]);
  });
});

describe('Kleene logic', () => {
  const known = solo({ a: 10, b: 1 });
  const a = scalar('a', '>=', 5);
  const bFails = scalar('b', '>=', 100);
  const missing = scalar('missing', '>=', 1);

  it('fails a conjunction on any definite failure, and leaves it unknown when only doubt remains', () => {
    expect(evaluate({ kind: 'all', children: [a, bFails, missing] }, known).verdict).toBe('failed');
    expect(evaluate({ kind: 'all', children: [a, missing] }, known).verdict).toBe('unknown');
  });

  it('satisfies a disjunction on one success, and leaves it unknown when the rest failed', () => {
    expect(evaluate({ kind: 'any', children: [bFails, a, missing] }, known).verdict).toBe(
      'satisfied',
    );
    const trace = evaluate({ kind: 'any', children: [bFails, missing] }, known);
    expect(trace.verdict).toBe('unknown');
    expect(trace.unknownReason).toBe('missing_value');
  });

  it('negates definite answers and leaves unknown alone', () => {
    expect(evaluate({ kind: 'not', child: a }, known).verdict).toBe('failed');
    expect(evaluate({ kind: 'not', child: missing }, known).verdict).toBe('unknown');
  });

  it('never passes a negation on a figure no document backs when evidence is required', () => {
    const notHigh: ExpressionNode = { kind: 'not', child: bFails };
    const strict = evaluateNode(notHigh, memberSubject(known, 0, false), {
      ...NO_FX,
      requireEvidence: true,
    });
    expect(strict).toMatchObject({ verdict: 'unknown', unknownReason: 'unverified_evidence' });
    expect(evaluate(notHigh, known).verdict).toBe('satisfied');
  });

  it('nests the trace so the reason survives', () => {
    const trace = evaluate({ kind: 'all', children: [a, bFails] }, known);
    expect(trace.kind === 'all' && trace.children.map((child) => child.verdict)).toEqual([
      'satisfied',
      'failed',
    ]);
  });

  it('never answers an empty group vacuously', () => {
    expect(kleeneAnd([])).toBe('unknown');
    expect(kleeneOr([])).toBe('unknown');
    expect(kleeneNot('unknown')).toBe('unknown');
    expect(evaluate({ kind: 'all', children: [] }, solo()).verdict).toBe('unknown');
  });

  it('evaluates against a capability built without the helper', () => {
    const bid: Bid = { members: [{ capability: capability({ a: 1 }) }] };
    expect(evaluate(scalar('a', '==', 1), bid).verdict).toBe('satisfied');
  });
});
