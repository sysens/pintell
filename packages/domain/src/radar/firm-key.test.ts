import { describe, expect, it } from 'vitest';

import { nameKey } from '../compliance/sanctions/names.js';
import { looseFirmKey } from './firm-key.js';

describe('looseFirmKey', () => {
  it('folds the Turkish spellings and generic words TenderRadar folded (World Bank list, December 2026)', () => {
    const listed = 'COSMOS YATIRIM HOLDING A.S.';
    const printed = 'Cosmos Yatırım Holding Anonim Şirketi';
    expect(nameKey(listed)).not.toBe(nameKey(printed));
    expect(looseFirmKey(printed)).toBe('cosmos yatirim');
    expect(looseFirmKey(listed)).toBe('cosmos yatirim');
    expect(looseFirmKey('GENÇ İNŞAAT LIMITED ŞIRKETI')).toBe(looseFirmKey('Genc Insaat Ltd. Sti.'));
    expect(looseFirmKey('Kontrolmatik Teknoloji Enerji ve Mühendislik A.Ş.')).toBe(
      looseFirmKey('KONTROLMATIK TEKNOLOJI ENERJI VE MUHENDISLIK A.S.'),
    );
    expect(looseFirmKey('Kalyon Grup Insaat')).toBe(looseFirmKey('KALYON GROUP INSAAT LLC'));
  });

  it('keeps the full key when the fold would leave a generic word or a short stem', () => {
    expect(looseFirmKey('International Consulting Group')).toBe('international consulting group');
    expect(looseFirmKey('Alpha Engineering')).toBe('alpha engineering');
    expect(looseFirmKey('Alpha Consulting')).not.toBe(looseFirmKey('Alpha Engineering'));
    // A leading "A S" is a name, not the Turkish legal form.
    expect(looseFirmKey('A S Construction')).toBe('a s construction');
  });
});
