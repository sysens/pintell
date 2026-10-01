import type { Declaration, ExpressionNode } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { requirement, solo } from './__fixtures__/bids.js';
import { assess, summarise } from './assessment.js';
import { explainAssessment, traceLines } from './explain.js';
import { declaredResult } from './requirement.js';

const turnover = requirement(
  { kind: 'scalar', key: 'annual_turnover_avg', op: '>=', value: 10_000_000 },
  { label: 'Average annual turnover' },
);
const iso = requirement(
  { kind: 'scalar', key: 'iso_9001', op: '==', value: true },
  { label: 'ISO 9001', isMandatory: false },
);
const experience = requirement(
  { kind: 'scalar', key: 'years_in_business', op: '>=', value: 5 },
  { label: 'Years in business' },
);
const all = [turnover, iso, experience];

describe('assess', () => {
  it('blocks on a failed mandatory requirement', () => {
    const result = assess(all, solo({ annual_turnover_avg: 1_000_000, years_in_business: 10 }));
    expect(result.status).toBe('blocked');
    expect(result.hardEligibilityPass).toBe(false);
    expect(result.blockers).toHaveLength(1);
  });

  it('reports a missing mandatory answer as incomplete, not blocked, and the hard pass as null', () => {
    const result = assess(all, solo({ annual_turnover_avg: 12_000_000 }));
    expect(result.status).toBe('incomplete');
    expect(result.hardEligibilityPass).toBeNull();
  });

  it('is eligible when everything is satisfied', () => {
    const result = assess(
      all,
      solo({ annual_turnover_avg: 12_000_000, years_in_business: 10, iso_9001: true }),
    );
    expect(result.status).toBe('eligible');
    expect(result.hardEligibilityPass).toBe(true);
  });

  it('lets neither an unknown nor a failed preference gate the hard pass', () => {
    const unknownIso = assess(
      all,
      solo({ annual_turnover_avg: 12_000_000, years_in_business: 10 }),
    );
    expect(unknownIso.status).toBe('eligible');
    expect(unknownIso.unknowns).toHaveLength(1);
    const failedIso = assess(
      all,
      solo({ annual_turnover_avg: 12_000_000, years_in_business: 10, iso_9001: false }),
    );
    expect(failedIso.status).toBe('eligible');
    expect(failedIso.blockers).toEqual([]);
  });

  it('reports coverage as the settled share', () => {
    expect(assess(all, solo({ annual_turnover_avg: 12_000_000 })).coverage).toBe(0.333);
  });

  it('rates nothing as unrated, not eligible', () => {
    const empty = summarise([]);
    expect([empty.status, empty.coverage, empty.hardEligibilityPass]).toEqual(['unrated', 0, true]);
    expect(empty.score.total).toBe(0);
  });

  it('keeps the input order and weighs the same rows it reports', () => {
    const result = assess(all, solo({ annual_turnover_avg: 12_000_000, years_in_business: 10 }));
    expect(result.results.map((entry) => entry.requirement.id)).toEqual(
      all.map((entry) => entry.id),
    );
    expect(result.score.counts).toEqual({ satisfied: 2, failed: 0, unknown: 1, total: 3 });
  });
});

describe('explanations', () => {
  it('names blockers and unknowns', () => {
    const text = explainAssessment(assess(all, solo({ annual_turnover_avg: 1_000_000 }))).join(
      '\n',
    );
    expect(text).toContain('Blocked by:');
    expect(text).toContain('Average annual turnover');
    expect(text).toContain('Not yet established:');
    expect(text).toContain('Years in business');
  });

  it('is positive only when nothing is outstanding, and names unmet preferences', () => {
    const satisfied = assess(
      all,
      solo({ annual_turnover_avg: 12_000_000, years_in_business: 10, iso_9001: true }),
    );
    expect(explainAssessment(satisfied)).toEqual(['All extracted requirements are satisfied.']);
    const preference = assess(
      all,
      solo({ annual_turnover_avg: 12_000_000, years_in_business: 10, iso_9001: false }),
    );
    expect(explainAssessment(preference)[0]).toBe('Preferences not met:');
  });

  it('carries the working for a real World Bank criterion', () => {
    const similar = requirement(
      {
        kind: 'count',
        entity: 'contracts',
        op: '>=',
        value: 2,
        label: 'Similar contracts',
        where: [{ field: 'value', op: '>=', value: { amount: 5_000_000, currency: 'USD' } }],
      },
      { label: 'Similar contracts (last 5 years, at least USD 5m)', appliesTo: 'jv_combined' },
    );
    const [entry] = assess([similar], solo({}, { contracts: [] })).results;
    const text = entry === undefined ? '' : traceLines(entry.result.trace).join('\n');
    expect(entry?.result.verdict).toBe('failed');
    expect(text).toContain('Similar contracts');
    expect(text).toContain('mandatory');
    expect(text).toContain('0 matching');
  });
});

describe('declarations', () => {
  const degree = requirement(
    { kind: 'scalar', key: 'degree', op: '==', value: 'masters' },
    { label: 'Advanced degree' },
  );
  const answers = (entries: [string, Declaration][]) => ({ declarations: new Map(entries) });

  it('leaves an unanswered requirement to the engine', () => {
    const entry = assess([degree], solo()).results[0];
    expect([entry?.result.verdict, entry?.decidedBy, entry?.declared]).toEqual([
      'unknown',
      'engine',
      null,
    ]);
  });

  it('settles with a yes what the engine could not, and says who said so', () => {
    const result = assess([degree], solo(), answers([[degree.id, 'yes']]));
    expect(result.status).toBe('eligible');
    const trace = result.results[0]?.result.trace;
    expect(trace?.kind).toBe('declaration');
    expect(result.results[0]?.decidedBy).toBe('declaration');
    expect(traceLines(declaredResult(degree, 'yes').trace)[0]).toContain(
      'declared by the bidder: yes',
    );
  });

  it('blocks the bid on a declared no', () => {
    const result = assess([degree], solo(), answers([[degree.id, 'no']]));
    expect([result.status, result.hardEligibilityPass]).toEqual(['blocked', false]);
  });

  it('never lets an answer overrule what the profile decides, and reports the conflict', () => {
    const bid = solo({ degree: 'bachelors' });
    expect(assess([degree], bid).results[0]?.result.verdict).toBe('failed');
    const answered = assess([degree], bid, answers([[degree.id, 'yes']]));
    const [entry] = answered.results;
    expect([entry?.result.verdict, entry?.decidedBy, entry?.conflict]).toEqual([
      'failed',
      'engine',
      true,
    ]);
    expect([answered.status, answered.selfDeclared, answered.conflicts]).toEqual([
      'blocked',
      false,
      answered.results,
    ]);
  });

  it('keeps an agreeing answer beside the engine without a conflict', () => {
    const bid = solo({ degree: 'masters' });
    const [entry] = assess([degree], bid, answers([[degree.id, 'yes']])).results;
    expect([entry?.result.verdict, entry?.decidedBy, entry?.conflict]).toEqual([
      'satisfied',
      'engine',
      false,
    ]);
  });

  it('marks a result that rests on an answer as self-declared', () => {
    const result = assess([degree, turnover], solo({ annual_turnover_avg: 12_000_000 }), {
      declarations: new Map([[degree.id, 'yes']]),
    });
    expect([result.status, result.selfDeclared]).toEqual(['eligible', true]);
    expect(result.results[0]?.engineVerdict).toBe('unknown');
  });

  it('keys answers by row id, so two rows with one key are two questions', () => {
    const node: ExpressionNode = { kind: 'scalar', key: 'degree', op: '==', value: 'masters' };
    const second = requirement(node, { key: degree.key });
    const result = assess(
      [degree, second],
      solo(),
      answers([
        [degree.id, 'yes'],
        [second.id, 'no'],
      ]),
    );
    expect(result.results.map((entry) => entry.result.verdict)).toEqual(['satisfied', 'failed']);
  });
});
