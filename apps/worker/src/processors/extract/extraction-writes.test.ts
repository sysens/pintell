import type { TenderRulesDraft } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { rulesOverEarlier } from './extraction-writes.js';

const STORED: TenderRulesDraft = {
  selectionMethod: 'QCBS',
  submissionLanguages: ['en'],
  jvAllowed: true,
  jvEvaluation: 'each_member',
  subconsultantExperienceCounted: false,
  oneEoiPerFirm: true,
  keyExpertsEvaluatedAtShortlist: null,
  ambiguityFlags: [],
  evidenceQuotes: ['Firms may associate in a joint venture.'],
};

const SILENT: TenderRulesDraft = {
  selectionMethod: null,
  submissionLanguages: [],
  jvAllowed: null,
  jvEvaluation: null,
  subconsultantExperienceCounted: null,
  oneEoiPerFirm: null,
  keyExpertsEvaluatedAtShortlist: null,
  ambiguityFlags: [],
  evidenceQuotes: ['Experts will not be evaluated at the shortlisting stage.'],
};

describe('rulesOverEarlier (a pass over the stored row)', () => {
  it('takes the first rules a notice gets as they are', () => {
    expect(rulesOverEarlier(STORED, null)).toEqual(STORED);
  });

  it('keeps what the earlier pass said where this one is silent or agrees', () => {
    const merged = rulesOverEarlier(
      { ...SILENT, selectionMethod: 'qcbs', keyExpertsEvaluatedAtShortlist: false },
      STORED,
    );
    expect(merged).toMatchObject({
      selectionMethod: 'qcbs',
      jvAllowed: true,
      jvEvaluation: 'each_member',
      keyExpertsEvaluatedAtShortlist: false,
      ambiguityFlags: [],
    });
    expect(merged.evidenceQuotes).toEqual([...SILENT.evidenceQuotes, ...STORED.evidenceQuotes]);
  });

  it('never lets the later pass win a disagreement: the rule turns unknown and flagged', () => {
    const merged = rulesOverEarlier({ ...STORED, jvAllowed: false, jvEvaluation: null }, STORED);
    expect(merged).toMatchObject({
      jvAllowed: null,
      jvEvaluation: 'each_member',
      oneEoiPerFirm: true,
      ambiguityFlags: ['versions_conflict'],
    });
  });
});
