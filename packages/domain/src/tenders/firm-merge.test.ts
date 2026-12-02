import { describe, expect, it } from 'vitest';

import { type FirmAppearance, mergeFirms } from './firm-merge.js';
import { companyNameKey } from './companies.js';

function seen(name: string, country: string | null, rows = 1): FirmAppearance {
  return { nameKey: companyNameKey(name), name, country, rows };
}

/** The firms the aliases describe, each as its sorted member keys (merged firms only). */
function firms(appearances: readonly FirmAppearance[]): string[][] {
  const byFirm = new Map<string, Set<string>>();
  for (const alias of mergeFirms(appearances)) {
    const members = byFirm.get(alias.firmKey) ?? new Set([alias.firmKey]);
    members.add(alias.nameKey);
    byFirm.set(alias.firmKey, members);
  }
  return [...byFirm.values()].map((members) => [...members].sort());
}

describe('mergeFirms: spellings of one firm', () => {
  it('joins Turkish letters and GRUP/GROUP (the ADAY case)', () => {
    expect(
      firms([seen('ADAY GRUP İNŞAAT', 'Turkiye', 21), seen('ADAY GROUP INSAAT', 'Turkey', 29)]),
    ).toEqual([['aday group insaat', 'aday grup insaat']]);
  });

  it('names the firm by its most printed key and maps the others to it', () => {
    expect(
      mergeFirms([
        seen('LLC ENCON', 'Kyrgyz Republic', 19),
        seen('ENCON LLC', 'Kyrgyz Republic', 2),
        seen('ENCON', 'Kyrgyz Republic', 8),
      ]),
    ).toEqual([
      { nameKey: 'encon', firmKey: 'llc encon' },
      { nameKey: 'encon llc', firmKey: 'llc encon' },
    ]);
  });

  it('reads Cyrillic in Latin and drops the legal form in either script', () => {
    expect(
      firms([
        seen('ООО «Навои Мухандислик»', 'Uzbekistan'),
        seen('Navoi Muhandislik LLC', 'Uzbekistan'),
      ]),
    ).toHaveLength(1);
  });

  it('reads Cyrillic letters hidden in a Latin word as the Latin ones', () => {
    expect(
      firms([
        seen('Closed Joint-stock Сompany "Kainar"', 'Kyrgyz Republic'),
        seen('CJSC KAINAR', 'Kyrgyz Republic'),
      ]),
    ).toHaveLength(1);
  });

  it('joins "&" and "and", dots, quotes and "Co., Ltd."', () => {
    expect(
      firms([
        seen('XINJIANG BEIXIN ROAD AND BRIDGE GROUP CO., LTD', 'China', 3),
        seen('Xinjiang Beixin Road & Bridge Group Co.,Ltd.', null),
      ]),
    ).toHaveLength(1);
  });

  it('joins the letters transliterations disagree on (kh/h, x/h, q/k, w/v)', () => {
    expect(
      firms([
        seen('SOKHTMON VAHDAT', 'Tajikistan'),
        seen('SOHTMON VAKHDAT LLC', 'Tajikistan'),
        seen('CHORTOQ ARXITEK QURILISH', 'Uzbekistan'),
        seen('CHORTOK ARHITEK KURILISH', 'Uzbekistan'),
        seen('FARWATER LTD', 'Kyrgyz Republic'),
        seen('FARVATER', 'Kyrgyz Republic'),
      ]),
    ).toHaveLength(3);
  });

  it('reads the country out of an address and its other spellings', () => {
    expect(
      firms([
        seen('ZAO LANIT', 'Moscow, Russian Federation (the), 109052', 11),
        seen('AO LANIT', 'Russia', 9),
      ]),
    ).toHaveLength(1);
  });

  it('joins a short name when both sides name the same country', () => {
    expect(
      firms([seen('LLC "AVT"', 'Kyrgyz Republic', 8), seen('AVT LTD', 'Kyrgyz Republic')]),
    ).toEqual([['avt ltd', 'llc avt']]);
  });

  it('gives a spelling without a country to the one firm its name fits', () => {
    expect(
      firms([
        seen('BAKER TILLY BISHKEK LLC', 'Kyrgyz Republic', 12),
        seen('BAKER TILLY BISHKEK', null),
      ]),
    ).toHaveLength(1);
  });

  it('does not depend on the order it reads the awards in', () => {
    const input = [
      seen('ADAY GRUP İNŞAAT', 'Turkiye', 5),
      seen('ADAY GROUP INSAAT', 'Turkey', 5),
      seen('KPMG LLC', 'Belarus'),
      seen('KPMG', null),
    ];
    expect(mergeFirms([...input].reverse())).toEqual(mergeFirms(input));
  });
});

describe('mergeFirms: different firms stay apart', () => {
  it('keeps firms that share a word but not their name', () => {
    expect(
      firms([
        seen('Pearl Construction LLC', 'Uzbekistan'),
        seen('Pearl Engineering LLC', 'Uzbekistan'),
        seen('Pearl LLC', 'Uzbekistan'),
      ]),
    ).toEqual([]);
  });

  it('keeps one name registered in two countries apart', () => {
    expect(
      firms([
        seen('KPMG LLC', 'Belarus'),
        seen('KPMG SA', 'Morocco'),
        seen('ERNST & YOUNG CJSC', 'Armenia'),
        seen('ERNST&YOUNG LLC', 'Kyrgyz Republic'),
      ]),
    ).toEqual([]);
  });

  it('keeps legal forms of different jurisdictions apart, country or not', () => {
    expect(
      firms([
        seen('Alstom Grid GmbH', 'Germany'),
        seen('Alstom Grid SAS', null),
        seen('Alstom Grid SPA', null),
      ]),
    ).toEqual([]);
  });

  it('lets forms of one jurisdiction join (SA and SAS are both French)', () => {
    expect(firms([seen('APELEM S.A.', 'France'), seen('APELEM S.A.S.', 'France')])).toHaveLength(1);
  });

  it('does not join a short name on a guess about its country', () => {
    expect(firms([seen('NUR', 'Kyrgyz Republic'), seen('"Nur Ltd"', null)])).toEqual([]);
  });

  it('leaves a spelling without a country alone when two firms fit it', () => {
    expect(
      firms([
        seen('UNIVERSAL GROUP', 'Kyrgyz Republic', 3),
        seen('Universal Group SRL', 'Moldova', 2),
        seen('Universal Group Ltd', null),
      ]),
    ).toEqual([]);
  });

  it('does not reorder words', () => {
    expect(firms([seen('SOFT PLUS', 'Uzbekistan'), seen('PLUS SOFT', 'Uzbekistan')])).toEqual([]);
  });

  it('keeps a joint venture apart from its lead firm', () => {
    expect(
      firms([
        seen('JV ABC Construction', 'Uzbekistan'),
        seen('ABC Construction LLC', 'Uzbekistan'),
      ]),
    ).toEqual([]);
  });

  it('keeps forms inside a name and words that only look like forms', () => {
    expect(
      firms([
        seen('AB MEDICAL UAB', 'Lithuania'),
        seen('AG MEDICAL', 'Lithuania'),
        seen('PROGRESS KG', 'Kyrgyz Republic'),
        seen('PROGRESS LLC', 'Kyrgyz Republic'),
        seen('Consortium Strabag AG and Strabag d.o.o.', null),
        seen('Consortium STRABAG SRL & STRABAG d.o.o.', null),
      ]),
    ).toEqual([]);
  });

  it('never merges a name with no Latin or Cyrillic letters', () => {
    expect(firms([seen('شرکت ساختمانی', 'Afghanistan'), seen('شرکت', 'Afghanistan')])).toEqual([]);
  });
});
