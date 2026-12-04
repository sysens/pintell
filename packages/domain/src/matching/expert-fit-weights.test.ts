import { describe, expect, it } from 'vitest';

import { EXPERT_FIT_GROUP_WEIGHTS, grade, assess } from './expert-fit-grade.js';
import { dataSheetGroupWeights } from './expert-fit-weights.js';

// The Data Sheet of sample 08 (a World Bank Request for Proposals), as its text layer reads.
const DATA_SHEET = `The number of points to be assigned to each of the above positions shall be
determined considering the following three sub-criteria and relevant
percentage weights:
1) General qualifications (general education, training, and experience): 20%
2) Adequacy for the Assignment (relevant education, training, experience in
the sector/similar assignments): 70%
3) Relevant experience in the region (working level fluency in local
language(s)/knowledge of local culture or administrative system,
government organization, etc.): 10%
Total weight:
100%`;

describe('dataSheetGroupWeights', () => {
  it('reads the three sub-criteria of a Data Sheet', () => {
    expect(dataSheetGroupWeights(`Section 2. ${DATA_SHEET}\n(iv) Transfer of knowledge`)).toEqual({
      general: 20,
      adequacy: 70,
      region: 10,
    });
  });

  it('reads the Russian wording', () => {
    expect(
      dataSheetGroupWeights(
        '1) Общая квалификация (общее образование, подготовка и опыт): 30%\n2) Соответствие заданию (опыт в секторе): 60%\n3) Опыт работы в регионе (знание языка): 10%',
      ),
    ).toEqual({ general: 30, adequacy: 60, region: 10 });
  });

  it('reads nothing from a block that is not filled in or does not make 100', () => {
    expect(dataSheetGroupWeights('General qualifications: [insert]%')).toBeNull();
    expect(dataSheetGroupWeights(DATA_SHEET.replace('70%', '60%'))).toBeNull();
    expect(
      dataSheetGroupWeights('Terms of Reference. The Team Leader shall have 15 years.'),
    ).toBeNull();
  });

  it('skips a mention of the sub-criteria before the block that weighs them', () => {
    expect(
      dataSheetGroupWeights(
        `Experts are scored on general qualifications and adequacy.\n${DATA_SHEET}`,
      ),
    ).toEqual({ general: 20, adequacy: 70, region: 10 });
  });
});

describe('grading by the weights of the document', () => {
  it('weighs the general qualifications by what the Data Sheet gives them', () => {
    const assessed = [assess('experience', 'partial', { credit: 0.5 }), assess('title', 'met')];
    // Half of 25 and all of 60 by default; half of 20 and all of 70 by sample 08's Data Sheet.
    expect(grade(assessed, EXPERT_FIT_GROUP_WEIGHTS).score).toBe(85);
    expect(grade(assessed, { general: 20, adequacy: 70, region: 10 }).score).toBe(89);
  });
});
