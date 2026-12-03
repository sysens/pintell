import { describe, expect, it } from 'vitest';

import { companyNameKey } from './companies.js';
import { type FirmAppearance, mergeFirms } from './firm-merge.js';
import { firmName, firmTokens } from './firm-names.js';
import { turkishWords } from './firm-turkish.js';

function seen(name: string, country: string | null = 'Turkey', rows = 1): FirmAppearance {
  return { nameKey: companyNameKey(name), name, country, rows };
}

function merged(...names: string[]): number {
  return new Set(mergeFirms(names.map((name) => seen(name))).map((alias) => alias.firmKey)).size;
}

describe('turkishWords', () => {
  it('writes the short forms out and drops "ve" in a Turkish name', () => {
    expect(turkishWords(['arikan', 'ins', 'taah', 'tic', 've', 'san', 'a', 's'])).toEqual([
      'arikan',
      'insaat',
      'taahhut',
      'ticaret',
      'sanayi',
      'a',
      's',
    ]);
  });

  it('leaves a name with fewer than two Turkish words alone', () => {
    expect(turkishWords(['san', 'marco', 'trading'])).toBeNull();
    expect(turkishWords(['dan', 'tur', 'consult'])).toBeNull();
    expect(turkishWords(['ozka', 'insaat', 'a', 's'])).toBeNull();
  });
});

describe('Turkish names in firmName', () => {
  it('reads dots as word breaks, so "İNŞ.TAAH." is two words', () => {
    expect(firmTokens('ADAY GRUP TAAHHUT TURIZM INS.HAYV.VE TARIM DAN.TIC.LTD.STI')).toEqual([
      'aday',
      'group',
      'taahhut',
      'turizm',
      'insaat',
      'hayvancilik',
      'tarim',
      'danismanlik',
      'ticaret',
      'ltd',
      'sti',
    ]);
  });

  it('drops the long legal forms as A.Ş. and Ltd. Şti.', () => {
    expect(firmName('OTOKAR OTOMOTIV VE SAVUNMA SANAYI ANONIM SIRKETI')).toMatchObject({
      core: 'otokar otomotiv savunma sanayi',
      places: ['tr'],
    });
    expect(firmName('NTF INSAAT TICARET LIMITED SIRKETI').core).toBe('ntf insaat ticaret');
  });

  it('keeps other names as before: dots inside an abbreviation are deleted', () => {
    expect(firmTokens('AR.MEDTECHNICA L.L.C.')).toEqual(['armedtechnica', 'llc']);
  });
});

describe('mergeFirms on Turkish names', () => {
  it('joins the full name and its trade-register short form', () => {
    expect(
      merged(
        'ARIKAN İNŞAAT TAAHHÜT TİCARET VE SANAYİ ANONİM ŞİRKETİ',
        'ARIKAN İNŞ. TAAH. TIC. VE SAN. A.Ş.',
      ),
    ).toBe(1);
    expect(merged('NTF INSAAT TICARET LIMITED SIRKETI', 'NTF INS. TIC')).toBe(1);
    expect(
      merged(
        'VIKING EGITIM ARACLARI VE TIC.',
        'VIKING EGITIM ARACLARI VE TIC. ANONIM SIRKETI',
        'VIKING Egitim Araclari ve Ticaret A.S.',
      ),
    ).toBe(1);
  });

  it('joins the possessive and plain endings and "Sanayii"', () => {
    expect(
      merged(
        'MYB Rönesans Sağlık Hiz. İç ve Dış Tic. Ltd. Şti.',
        'MYB Ronesans Saglık Hizmetleri Ic ve Dıs Tic. Ltd. Sti.',
      ),
    ).toBe(1);
    expect(
      merged(
        'ANADOLU ISUZU OTOMOTIV SANAYII VE TICARET ANONIM SIRKETI',
        'ANADOLU ISUZU OTOMOTIV SANAYI VE TICARET A.Ş.',
      ),
    ).toBe(1);
  });

  it('keeps firms that share a first word but not their name', () => {
    expect(merged('FUJIFILM DIS TICARET A.S.', 'FUJIFILM HEALTHCARE TURKEY SAGLIK A.S.')).toBe(0);
    expect(merged('YUKSEL PROJE A.S.', 'YUKSEL PROJE ULUSLARARASI A.S.')).toBe(0);
    expect(merged('ADAY GROUP', 'ADAY GRUP İNŞAAT TAAHHÜT TURİZM LİMİTED ŞİRKETİ')).toBe(0);
  });

  it('does not guess at letters lost upstream', () => {
    expect(
      merged('ADAY GRUP NAAT TAAH. TUR. LTD. TI.', 'ADAY GRUP İNŞ. TAAH. TUR. LTD. ŞTİ.'),
    ).toBe(0);
  });

  it('keeps a Turkish and a foreign legal form apart', () => {
    expect(
      mergeFirms([
        seen('ATLAS INSAAT TICARET ANONIM SIRKETI', null),
        seen('ATLAS INSAAT TICARET GMBH', null),
      ]),
    ).toEqual([]);
  });
});
