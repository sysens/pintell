import { describe, expect, it } from 'vitest';

import { distinctReasons, reasonTone } from './match-reasons';

describe('reasonTone', () => {
  it('keeps a missing fact apart from a met one', () => {
    expect(reasonTone('experience_unknown')).toBe('unknown');
    expect(reasonTone('financial_unknown')).toBe('unknown');
    expect(reasonTone('eligibility_unknown')).toBe('unknown');
    expect(reasonTone('no_requirements')).toBe('unknown');
  });

  it('marks what counts against the tender as adverse', () => {
    expect(reasonTone('sector_mismatch')).toBe('adverse');
    expect(reasonTone('experience_years_short')).toBe('adverse');
    expect(reasonTone('geography_no_presence')).toBe('adverse');
    expect(reasonTone('eligibility_failed')).toBe('adverse');
  });

  it('marks what counts for the tender as favourable', () => {
    expect(reasonTone('sector_match')).toBe('favourable');
    expect(reasonTone('geography_country_match')).toBe('favourable');
    expect(reasonTone('eligibility_passed')).toBe('favourable');
  });
});

describe('distinctReasons', () => {
  it('drops a reason repeated with the same figures, keeping order', () => {
    const reasons = distinctReasons([
      { code: 'experience_unknown', params: {} },
      { code: 'geography_country_match', params: { country: 'Georgia' } },
      { code: 'experience_unknown', params: {} },
      { code: 'geography_country_match', params: { country: 'Armenia' } },
    ]);
    expect(reasons.map((reason) => reason.code)).toEqual([
      'experience_unknown',
      'geography_country_match',
      'geography_country_match',
    ]);
  });

  it('treats the same figures in another key order as the same reason', () => {
    expect(
      distinctReasons([
        { code: 'experience_years_met', params: { years: 5, target: 3 } },
        { code: 'experience_years_met', params: { target: 3, years: 5 } },
      ]),
    ).toHaveLength(1);
  });
});
