import type { SimilarAward } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { awardPassage } from './award-passage';

const award: SimilarAward = {
  noticeId: 'OP00123',
  title: 'Supervision of the Amu-Bukhara canal works',
  countries: ['Uzbekistan'],
  category: 'consulting',
  subcategory: 'engineering',
  projectId: 'P123456',
  projectName: null,
  sourceUrl: 'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP00123',
  awardDate: '2025-04-01',
  contractPrice: { amount: 1_250_000, currency: 'USD' },
  contractDuration: null,
  bidders: { awarded: [], evaluated: [], rejected: [] },
  matchScore: 0.82,
  matchPassage: 'Construction supervision of irrigation canal rehabilitation.',
  matchCitation: {
    kind: 'text',
    chunkId: '99999999-9999-4999-8999-999999999999',
    documentId: null,
    start: 120,
    end: 180,
  },
};

describe('awardPassage', () => {
  it('opens the matched sentence as an award citation in the dock', () => {
    expect(awardPassage(award)).toEqual({
      key: 'text:99999999-9999-4999-8999-999999999999:120-180',
      title: award.title,
      sourceType: 'award',
      noticeId: 'OP00123',
      page: null,
      snippet: award.matchPassage,
      citation: award.matchCitation,
    });
  });

  it('offers nothing to open when the passage could not be located exactly', () => {
    expect(awardPassage({ ...award, matchCitation: null })).toBeNull();
    expect(
      awardPassage({ ...award, matchCitation: { kind: 'record', noticeId: 'OP00123' } }),
    ).toBeNull();
  });
});
