import { describe, expect, it } from 'vitest';

import {
  languageCopy,
  namesQualificationCriteria,
  QUALIFICATION_CRITERIA_EXTRA,
  readingOrder,
} from './reading-order.js';

describe('languageCopy', () => {
  const key = (name: string) => languageCopy([null, name]);

  it('gives the Russian and English copies of a document one key (EBRD, 2026-12-02)', () => {
    for (const [russian, english] of [
      ['VI - Requirements (RU).docx', 'VI - Requirements (EN).docx'],
      [
        'Section VI Requirements_Talas_WWTP_rus.docx',
        'Section VI Requirements_Talas_WWTP_eng.docx',
      ],
      [
        'VI - Requirements - RUS (final) 2026-11-09.docx',
        'VI - Requirements - ENG (final) 2026-11-09.docx',
      ],
      ['VI - Requirements (W) RUS 2026-11-06.docx', 'VI - Requirements (W) ENG 2026-11-06.docx'],
      ['56504_C2_VI - Requirements (C)_R_v1.0.docx', '56504_C2_VI - Requirements (C)_v1.0.docx'],
      [
        'IV - Eligibility and Qualification Criteria (W) - R.docx',
        'IV - Eligibility and Qualification Criteria (W).docx',
      ],
      [
        'Annexes_rus_eng_TS_Part 3_Mechanical Works_RU.docx',
        'Annexes_rus_eng_TS_Part 3_Mechanical Works_EN.docx',
      ],
    ] as const) {
      expect(key(russian)?.key).toBe(key(english)?.key);
      expect(key(russian)?.marked).toBe(true);
      expect(key(russian)?.language).toBe('ru');
      expect(key(english)?.language).not.toBe('ru');
    }
  });

  it('joins copies whose names differ by a Cyrillic letter drawn like a Latin one (EBRD-44736267)', () => {
    // The Russian copy's "(C)" is a Latin C; the English copy's, written \u0421, a Cyrillic Es.
    const russian = key('56504_C2_IV - Eligibility and Qualification Criteria (C) - R_v1.0.docx');
    const english = key('56504_C2_IV - Eligibility and Qualification Criteria (\u0421)_v1.0.docx');
    expect(english?.key).toBe(russian?.key);
    expect(russian?.language).toBe('ru');
    expect(english?.language).toBeNull();
    // Folded after the marks are found: a Cyrillic mark still reads as one.
    expect(key('Раздел VI - Требования (рус).docx')?.key).toBe(
      key('Раздел VI - Требования (англ).docx')?.key,
    );
    expect(key('Раздел VI - Требования (англ).docx')?.language).toBe('en');
  });

  it('tells the language from the last mark, and none from an unmarked name', () => {
    expect(key('Annexes_rus_eng_TS_Part 3_Mechanical Works_EN.docx')?.language).toBe('en');
    expect(key('VI - Requirements - ENG (final) 2026-11-09.docx')?.language).toBe('en');
    expect(key('Раздел VI - Требования (рус).docx')?.language).toBe('ru');
    expect(key('56504_C2_VI - Requirements (C)_v1.0.docx')?.language).toBeNull();
  });

  it('keeps apart files a mark does not join, and reads the file name over the title', () => {
    expect(key('IV - Criteria (C) - E SO Superv.docx')?.key).not.toBe(
      key('IV - Criteria (C) - F SO Superv.docx')?.key,
    );
    expect(key('Part 3_chlorination building-1.pdf')?.key).not.toBe(
      key('Part 3_chlorination building-2.pdf')?.key,
    );
    expect(key('Terms of Reference.pdf')).toEqual({
      key: 'terms of reference',
      marked: false,
      language: null,
    });
    expect(languageCopy(['Section VI Requirements_Annex_.zip', 'TS_Part 3_RU.docx'])?.key).toBe(
      'ts part 3',
    );
    expect(languageCopy([null, '  '])).toBeNull();
  });
});

describe('namesQualificationCriteria', () => {
  it('knows the qualification criteria by the names banks give them', () => {
    for (const name of [
      'IV - Eligibility and Qualification Criteria (W) - R.docx',
      '4. Eligibility and Qualification Criteria',
      'Section III - Evaluation and Qualification Criteria',
      'Qualification Requirements for Bidders.pdf',
      'Раздел IV. Критерии правомочности и квалификации',
      'Квалификационные требования.docx',
    ]) {
      expect(namesQualificationCriteria([null, name])).toBe(true);
    }
  });

  it('does not take a requirements section, an annex or a drawing for them', () => {
    for (const name of [
      'VI - Requirements (W) RUS 2026-11-06.docx',
      'Section VI Requirements_Annex_TS_Part 3_Mechanical Works_RU.docx',
      'VI - Requirements - Part 3 Drawings.pdf',
      'ESIA_SWP-03-01 ESIA Pashkurt ENG.docx',
      'Terms of Reference',
    ]) {
      expect(namesQualificationCriteria([name, null])).toBe(false);
    }
    expect(namesQualificationCriteria([])).toBe(false);
  });
});

describe('readingOrder', () => {
  const doc = (id: string, size: number, qualificationCriteria = false, rank = 0) => ({
    id,
    rank,
    size,
    qualificationCriteria,
  });

  it('reads the qualification criteria besides the three longest (EBRD-48004099, 2026-12-02)', () => {
    const { selected, skipped } = readingOrder(
      [
        doc('mechanical-specification', 162_567),
        doc('construction-specification', 131_788),
        doc('electrical-specification', 119_734),
        doc('requirements', 49_295),
        doc('criteria', 12_618, true),
      ],
      3,
    );
    expect(selected.map((entry) => entry.id)).toEqual([
      'criteria',
      'mechanical-specification',
      'construction-specification',
      'electrical-specification',
    ]);
    expect(skipped.map((entry) => entry.id)).toEqual(['requirements']);
  });

  it('reads one copy of the criteria besides; another copy takes no slot from the experts', () => {
    const { selected, skipped } = readingOrder(
      [
        doc('criteria-ru', 9_863, true),
        doc('criteria-en', 8_868, true),
        doc('requirements-ru', 58_481),
        doc('requirements-en', 54_114),
        doc('annex', 32_798),
      ],
      3,
    );
    expect(QUALIFICATION_CRITERIA_EXTRA).toBe(1);
    expect(selected.map((entry) => entry.id)).toEqual([
      'criteria-ru',
      'requirements-ru',
      'requirements-en',
      'annex',
    ]);
    expect(skipped.map((entry) => entry.id)).toEqual(['criteria-en']);
  });

  it('reads no more than the cap when nothing is named as the criteria', () => {
    const { selected } = readingOrder([doc('a', 3), doc('b', 2), doc('c', 1)], 2);
    expect(selected.map((entry) => entry.id)).toEqual(['a', 'b']);
  });

  it('keeps kind, then length, then id among the rest', () => {
    const { selected } = readingOrder(
      [doc('b', 10), doc('a', 10), doc('long', 99), doc('template', 500, false, 5)],
      4,
    );
    expect(selected.map((entry) => entry.id)).toEqual(['long', 'a', 'b', 'template']);
  });

  const copy = (name: string) => languageCopy([null, name]);

  it('reads the English copy of a document, though the Russian one is longer (EBRD-36513076)', () => {
    const { selected, skipped } = readingOrder(
      [
        { ...doc('requirements-ru', 153_772), copy: copy('VI - Requirements (RU).docx') },
        { ...doc('requirements-en', 145_994), copy: copy('VI - Requirements (EN).docx') },
        { ...doc('drawings', 335_248), copy: copy('VI - Requirements - Part 3 Drawings.pdf') },
        { ...doc('annex', 40_000), copy: copy('Annex 4.docx') },
      ],
      3,
    );
    expect(selected.map((entry) => entry.id)).toEqual(['drawings', 'requirements-en', 'annex']);
    expect(skipped.map((entry) => entry.id)).toEqual(['requirements-ru']);
  });

  it('reads the unmarked copy over the one marked Russian, and the English one over both', () => {
    const plain = readingOrder(
      [
        { ...doc('marked-r', 60_000), copy: copy('56504_C2_VI - Requirements (C)_R_v1.0.docx') },
        { ...doc('unmarked', 50_000), copy: copy('56504_C2_VI - Requirements (C)_v1.0.docx') },
      ],
      3,
    );
    expect(plain.selected.map((entry) => entry.id)).toEqual(['unmarked']);
    expect(plain.skipped.map((entry) => entry.id)).toEqual(['marked-r']);

    const three = readingOrder(
      [
        { ...doc('ru', 30, true), copy: copy('IV - Criteria (RU).docx') },
        { ...doc('plain', 20, true), copy: copy('IV - Criteria.docx') },
        { ...doc('en', 10, true), copy: copy('IV - Criteria (EN).docx') },
      ],
      3,
    );
    expect(three.selected.map((entry) => entry.id)).toEqual(['en']);
    expect(three.skipped.map((entry) => entry.id)).toEqual(['ru', 'plain']);
  });

  it('reads one copy of the criteria though one name has a Cyrillic look-alike (EBRD-44736267)', () => {
    const { selected, skipped } = readingOrder(
      [
        {
          ...doc('criteria-ru', 9_863, true),
          copy: copy('56504_C2_IV - Eligibility and Qualification Criteria (C) - R_v1.0.docx'),
        },
        {
          ...doc('criteria-en', 8_868, true),
          copy: copy('56504_C2_IV - Eligibility and Qualification Criteria (\u0421)_v1.0.docx'),
        },
        {
          ...doc('requirements-ru', 58_481),
          copy: copy('56504_C2_VI - Requirements (C)_R_v1.0.docx'),
        },
        {
          ...doc('requirements-en', 54_114),
          copy: copy('56504_C2_VI - Requirements (C)_v1.0.docx'),
        },
      ],
      3,
    );
    expect(selected.map((entry) => entry.id)).toEqual(['criteria-en', 'requirements-en']);
    expect(skipped.map((entry) => entry.id)).toEqual(['requirements-ru', 'criteria-ru']);
  });

  it('never takes two files of one plain name for copies', () => {
    const plain = copy('Specification.pdf');
    const { selected, skipped } = readingOrder(
      [
        { ...doc('lot-1', 20), copy: plain },
        { ...doc('lot-2', 10), copy: plain },
        { ...doc('lot-1-ru', 30), copy: copy('Specification (RU).pdf') },
      ],
      3,
    );
    expect(selected.map((entry) => entry.id)).toEqual(['lot-1', 'lot-2']);
    expect(skipped.map((entry) => entry.id)).toEqual(['lot-1-ru']);
  });
});
