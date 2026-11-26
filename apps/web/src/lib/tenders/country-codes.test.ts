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

  it('covers every country the change feed brings, in each feed’s spelling', () => {
    expect(countryIso2('Syrian Arab Republic')).toBe('SY');
    expect(countryIso2('Bosnia and Herzegovina')).toBe('BA');
    expect(countryIso2('Congo, Republic of')).toBe('CG');
    expect(countryIso2('Congo, Democratic Republic of')).toBe('CD');
    expect(countryIso2('Guinea-Bissau')).toBe('GW');
    expect(countryIso2('Lao PDR')).toBe('LA');
    expect(countryIso2('Marshall Islands')).toBe('MH');
    expect(countryIso2('Sao Tome and Principe')).toBe('ST');
    expect(countryIso2('West Bank and Gaza')).toBe('PS');
    expect(countryIso2('Gambia, The')).toBe('GM');
    expect(countryIso2('Korea, Republic of')).toBe('KR');
    expect(countryIso2('Viet Nam')).toBe('VN');
    expect(countryIso2('Sénégal')).toBe('SN');
    expect(countryIso2('Tchad')).toBe('TD');
    expect(countryIso2('RDC')).toBe('CD');
    expect(countryIso2('Kosovo')).toBe('XK');
  });

  it('has no code for a regional bucket or an unknown name', () => {
    expect(countryIso2('Central Asia')).toBeNull();
    expect(countryIso2('Western Balkans')).toBeNull();
    expect(countryIso2('World')).toBeNull();
    expect(countryIso2('Atlantis')).toBeNull();
  });
});
