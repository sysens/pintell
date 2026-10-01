import { describe, expect, it } from 'vitest';

import { countryIso2 } from './country-codes';

describe('countryIso2', () => {
  it('reads the banks’ own spellings', () => {
    expect(countryIso2('Kyrgyz Republic')).toBe('KG');
    expect(countryIso2('Russian Federation')).toBe('RU');
    expect(countryIso2('Egypt, Arab Republic of')).toBe('EG');
  });

  it('ignores case, accents and spacing', () => {
    expect(countryIso2('Türkiye')).toBe('TR');
    expect(countryIso2('  uzbekistan ')).toBe('UZ');
  });

  it('has no code for a regional bucket or an unknown name', () => {
    expect(countryIso2('Central Asia')).toBeNull();
    expect(countryIso2('Atlantis')).toBeNull();
  });
});
