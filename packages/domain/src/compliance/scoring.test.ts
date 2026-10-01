import type { Verdict } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { assessmentPayload } from './reporting.js';
import { requirement, solo } from './__fixtures__/bids.js';
import { assess } from './assessment.js';
import { scoreRows, weightOf, type ScoreRow } from './scoring.js';

const row = (importance: string | null, verdict: Verdict, isMandatory: boolean): ScoreRow => ({
  importance,
  verdict,
  isMandatory,
});

describe('weightOf', () => {
  it('weighs a gate above a preference', () => {
    expect(weightOf('high')).toBeGreaterThan(weightOf('low'));
    expect([weightOf('high'), weightOf('medium'), weightOf('low')]).toEqual([5, 3, 1]);
  });

  it('weighs an unjudged criterion as medium — blank must not mean weightless', () => {
    expect(weightOf('')).toBe(weightOf('medium'));
    expect(weightOf(null)).toBe(weightOf('medium'));
    expect(weightOf(undefined)).toBe(weightOf('medium'));
    expect(weightOf(' HIGH ')).toBe(5);
  });

  it('lands an unknown level on the default, never on zero', () => {
    expect(weightOf('critical')).toBe(weightOf('medium'));
  });

  it('does not let a couple of preferences offset one missed gate', () => {
    const score = scoreRows([
      row('high', 'unknown', true),
      row('low', 'satisfied', false),
      row('low', 'satisfied', false),
    ]);
    expect(score.score).toBeLessThan(0.5);
  });
});

describe('scoreRows', () => {
  it('divides over weight, not rows: half the rows is not half the tender', () => {
    const score = scoreRows([row('high', 'satisfied', true), row('low', 'unknown', false)]);
    expect([score.earned, score.total]).toEqual([5, 6]);
  });

  it('fills the bar only with satisfied criteria', () => {
    const score = scoreRows([row('medium', 'unknown', true)]);
    expect(score.score).toBe(0);
    expect(score.open).toBe(3);
  });

  it('reports what is open apart from what is lost', () => {
    const score = scoreRows([
      row('high', 'satisfied', true),
      row('high', 'unknown', true),
      row('high', 'failed', true),
    ]);
    expect(score.score).toBeCloseTo(5 / 15);
    expect(score.ceiling).toBeCloseTo(10 / 15);
  });

  it('never lets answering more recover a failed criterion', () => {
    expect(
      scoreRows([row('high', 'failed', true), row('low', 'unknown', false)]).ceiling,
    ).toBeLessThan(1);
  });

  it('blocks on a mandatory failure however high the percentage', () => {
    const score = scoreRows([
      row('low', 'failed', true),
      ...Array.from({ length: 4 }, () => row('high', 'satisfied', true)),
    ]);
    expect(score.score).toBeGreaterThan(0.9);
    expect(score.blocked).toBe(true);
  });

  it('does not block on a failed preference', () => {
    expect(scoreRows([row('low', 'failed', false)]).blocked).toBe(false);
  });

  it('scores nothing as zero rather than a vacuous hundred', () => {
    const score = scoreRows([]);
    expect([score.score, score.ceiling, score.total]).toEqual([0, 0, 0]);
  });

  it('publishes the weights behind the fraction', () => {
    const score = scoreRows([
      row('high', 'satisfied', true),
      row(null, 'failed', false),
      row('low', 'unknown', false),
    ]);
    expect(score.earned + score.open + score.lost).toBe(score.total);
    expect(score.counts).toEqual({ satisfied: 1, failed: 1, unknown: 1, total: 3 });
  });

  it('splits by level, to say which half is missing', () => {
    const score = scoreRows([
      row('high', 'unknown', true),
      row('low', 'satisfied', false),
      row('bogus', 'satisfied', true),
    ]);
    expect(score.byImportance.high).toEqual({ earned: 0, total: 5, count: 1 });
    expect(score.byImportance.low).toEqual({ earned: 1, total: 1, count: 1 });
    expect(score.byImportance.medium).toEqual({ earned: 3, total: 3, count: 1 });
  });
});

describe('score through an assessment', () => {
  const gate = requirement(
    { kind: 'scalar', key: 'registration', op: '==', value: true },
    { importance: 'high' },
  );
  const preference = requirement(
    { kind: 'scalar', key: 'iso_14001', op: '==', value: true },
    { importance: 'low', isMandatory: false },
  );

  it('moves further for a gate than for a preference', () => {
    const none = assessmentPayload(assess([gate, preference], solo()), solo());
    expect([none.score.score, none.score.total]).toEqual([0, 6]);
    const afterPreference = assess([gate, preference], solo(), {
      declarations: new Map([[preference.id, 'yes']]),
    });
    expect(assessmentPayload(afterPreference, solo()).score.score).toBe(0.1667);
    const afterGate = assess([gate, preference], solo(), {
      declarations: new Map([[gate.id, 'yes']]),
    });
    expect(assessmentPayload(afterGate, solo()).score.score).toBe(0.8333);
  });
});
