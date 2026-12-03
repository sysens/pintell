import { describe, expect, it } from 'vitest';

import { documentRoles } from './document-roles.js';
import { languageCopy, readingOrder } from './reading-order.js';

/** File names of the seven open EBRD notices (2026-12-03). */
const roles = (name: string) => documentRoles([null, name]);

describe('documentRoles', () => {
  it('knows Section VI itself, not its annexes, parts or drawings', () => {
    for (const name of [
      'VI - Requirements (W) ENG 2026-11-06.docx',
      'VI - Requirements - ENG (final) 2026-11-09.docx',
      'VI - Requirements.docx',
      'Section VI Requirements_Talas_WWTP_eng.docx',
      '56504_C2_VI - Requirements (C)_v1.0.docx',
      "Section VII. Works' Requirements.pdf",
      'Terms of Reference.pdf',
    ]) {
      expect(roles(name).requirementsSection, name).toBe(true);
    }
    for (const name of [
      'VI - Requirements - Part 3 Drawings.pdf',
      'Section VI Requirements_Annex_TS_Part 3_Mechanical Works_RU.docx',
      'Annexes to VI Requirements_4.2 Laboratory equipment.docx',
      'IV - Eligibility and Qualification Criteria (W).docx',
    ]) {
      expect(roles(name).requirementsSection, name).toBe(false);
    }
  });

  it('knows impact studies, drawings and site investigations', () => {
    for (const name of [
      'ESIA_SWP-03-01 ESIA Pashkurt ENG.docx',
      'Annexes ENG_TSNW-T04 - ESIA Boz-Su - ENG.docx',
      'ESIA_SWP-03-01 Environmental Assessment RUS.pdf',
      'Fayzobod_ESAP.pdf',
      'VI - Requirements - Part 3 Drawings.pdf',
      'Annexes ENG_TWIP-04 Kadiriya_2 - Kadirya WTP. Diagram of the Pipelines in Filter Hall.pdf',
      'Geotechnical Investigations Report_Geological Investigations Conclusion RUS.pdf',
      'Hydrogeological Report_CONCLUSION Hydrogeological 28.11.2024 ENG.docx',
    ]) {
      expect(roles(name).study, name).toBe(true);
    }
  });

  it('never takes Terms of Reference, a specification or a contract for a study', () => {
    for (const name of [
      'Drawings_ToR for Design- SWP-03.pdf',
      'Terms of Reference for the ESIA update.pdf',
      'Section VI Requirements_Annex_TS_Part 2_Construction Works_RU.docx',
      'Explanatory Note_SWP-03-01 Explanatory Note ENG.docx',
      'Contractor ESHS obligations.docx',
    ]) {
      expect(roles(name).study, name).toBe(false);
    }
  });
});

describe('readingOrder with the roles', () => {
  const doc = (id: string, name: string, size: number) => ({
    id,
    rank: 0,
    size,
    qualificationCriteria: /eligibility/i.test(name),
    copy: languageCopy([null, name]),
    ...roles(name),
  });

  it('reads Section VI before longer annexes, and no impact study (EBRD-43047855)', () => {
    const { selected, skipped } = readingOrder(
      [
        doc('criteria', 'IV - Eligibility and Qualification Criteria (W) 09.11.2026.docx', 10_772),
        doc('vi', 'VI - Requirements - ENG (final) 2026-11-09.docx', 243_343),
        doc('esia-ru', 'Annexes RUS_ESIA  Boz-Su - RUS.docx', 222_349),
        doc('esia-en', 'Annexes ENG_TSNW-T04 - ESIA Boz-Su - ENG.docx', 221_126),
        doc('esap', 'Annexes ENG_ESAP Tashkent Water Improvement Project.pdf', 23_163),
      ],
      3,
    );
    expect(selected.map((entry) => entry.id)).toEqual(['criteria', 'vi']);
    expect(skipped.map((entry) => entry.id)).toEqual(['esia-ru', 'esia-en', 'esap']);
  });

  it('takes Section VI over the longest specification (EBRD-48004099)', () => {
    const { selected } = readingOrder(
      [
        doc(
          'mechanical',
          'Section VI Requirements_Annex_TS_Part 3_Mechanical Works_RU.docx',
          162_567,
        ),
        doc(
          'construction',
          'Section VI Requirements_Annex_TS_Part 2_Construction Works_RU.docx',
          131_788,
        ),
        doc(
          'electrical',
          'Section VI Requirements_Annex_TS_Part 4_Electrical Works_RU.docx',
          119_734,
        ),
        doc('vi', 'VI - Requirements.docx', 48_380),
        doc('vi-ru', 'VI - Requirements_R.docx', 49_295),
      ],
      3,
    );
    expect(selected.map((entry) => entry.id)).toEqual(['vi', 'mechanical', 'construction']);
  });

  it('still reads the studies of a notice that holds nothing else', () => {
    const { selected } = readingOrder(
      [doc('esia', 'ESIA Main Report.pdf', 200_000), doc('drawings', 'Drawings_Lot-1.pdf', 30_000)],
      3,
    );
    expect(selected.map((entry) => entry.id)).toEqual(['esia', 'drawings']);
  });
});
