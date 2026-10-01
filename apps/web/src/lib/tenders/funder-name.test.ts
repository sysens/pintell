import { describe, expect, it } from 'vitest';

import { funderInitials, funderLabel } from './funder-name';

const label = (source: string) => `enum:${source}`;

describe('funderLabel', () => {
  it('names a synced bank by its enum label', () => {
    expect(funderLabel({ source: 'worldbank', funderName: null }, label)).toBe('enum:worldbank');
  });

  it('names a funder Pintell does not sync by the name the operator gave', () => {
    expect(funderLabel({ source: 'other', funderName: 'UNDP' }, label)).toBe('UNDP');
  });

  it('falls back to the generic label when an other funder has no name', () => {
    expect(funderLabel({ source: 'other', funderName: null }, label)).toBe('enum:other');
  });
});

describe('funderInitials', () => {
  it('keeps a short name that already is an abbreviation', () => {
    expect(funderInitials('UNDP')).toBe('UNDP');
    expect(funderInitials('IsDB')).toBe('IsDB');
  });

  it('draws the initials of the capitalised words', () => {
    expect(funderInitials('OPEC Fund for International Development')).toBe('OFID');
    expect(funderInitials('Agence Française de Développement')).toBe('AFD');
    expect(funderInitials('Asian Infrastructure Investment Bank')).toBe('AIIB');
  });

  it('keeps at most five letters', () => {
    expect(funderInitials('United Nations Industrial Development Organization Fund')).toBe('UNIDO');
  });

  it('gives none when the name has no capital to draw from', () => {
    expect(funderInitials('undp')).toBeNull();
    expect(funderInitials('— ')).toBeNull();
  });
});
