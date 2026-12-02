import { describe, expect, it } from 'vitest';

import { sanction } from './__fixtures__/inputs.js';
import { matchParticipant, prepareRadarSanctions } from './sanctions.js';

const DATES = { on: null, today: '2026-12-01' };

/** CNN Caucasia LLC as the IDB file lists it: a Baku address, Georgian registration. */
const caucasia = sanction('CNN Caucasia LLC', {
  country: 'Azerbaijan',
  nationality: 'Georgia',
  from: '2025-01-02',
  until: '2026-12-09',
});

function sameCountry(country: string | null, entry = caucasia): boolean | null {
  const [match] = matchParticipant(
    { name: 'CNN Caucasia', country },
    prepareRadarSanctions([entry]),
    DATES,
  );
  return match?.sameCountry ?? null;
}

describe('matchParticipant country', () => {
  it('takes the registration country as the same country, not only the address', () => {
    expect(sameCountry('Georgia')).toBe(true);
    expect(sameCountry('Azerbaijan')).toBe(true);
  });

  it('calls a country the list names nowhere another country', () => {
    expect(sameCountry('Armenia')).toBe(false);
  });

  it('cannot tell when either side is silent', () => {
    expect(sameCountry(null)).toBeNull();
    expect(sameCountry('Georgia', { ...caucasia, country: null, nationality: null })).toBeNull();
  });
});
