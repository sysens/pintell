import { describe, expect, it } from 'vitest';

import {
  namesQualificationCriteria,
  QUALIFICATION_CRITERIA_EXTRA,
  readingOrder,
} from './reading-order.js';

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
});
