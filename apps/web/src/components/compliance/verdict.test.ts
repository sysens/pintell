import { describe, expect, it } from 'vitest';

import { TALLY_ORDER, tallyVerdicts, VERDICT_STYLES } from './verdict';

describe('tallyVerdicts', () => {
  it('counts each verdict, zero for the ones not present', () => {
    expect(
      tallyVerdicts([{ verdict: 'satisfied' }, { verdict: 'unknown' }, { verdict: 'satisfied' }]),
    ).toEqual({ satisfied: 2, failed: 0, unknown: 1 });
  });

  it('is all zeros for an empty group', () => {
    expect(tallyVerdicts([])).toEqual({ satisfied: 0, failed: 0, unknown: 0 });
  });
});

describe('VERDICT_STYLES', () => {
  it('gives every verdict its own icon, so colour never carries it alone', () => {
    const icons = new Set(TALLY_ORDER.map((verdict) => VERDICT_STYLES[verdict].icon));
    expect(icons.size).toBe(TALLY_ORDER.length);
  });
});
