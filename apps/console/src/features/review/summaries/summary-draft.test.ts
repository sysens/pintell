import type { ConsoleSummaryDetail } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { approvalBody, draftOf, draftProblem, isCorrection, parseWeight } from './summary-draft';

const detail: ConsoleSummaryDetail = {
  noticeId: 'OP00312345',
  noticeTitle: 'Supervision consultant',
  noticeCountry: 'Uzbekistan',
  noticeDeadlineDate: '2026-10-01',
  scopeSummary: { en: 'Supervision of road works.', uz: null, ru: 'Надзор.' },
  extractionConfidence: 0.55,
  reviewStatus: 'pending',
  reviewedAt: null,
  reviewedBy: null,
  reviewNote: null,
  runId: null,
  evaluationCriteria: 1,
  requiredDocuments: 1,
  updatedAt: '2026-09-20T00:00:00.000Z',
  criteria: [
    {
      id: 'c1',
      criterion: 'Methodology',
      weightPercent: 40,
      evidenceQuote: 'Methodology — 40 points',
      grounding: 'verified',
      sourceDocumentId: null,
    },
  ],
  documents: [
    {
      id: 'd1',
      name: 'power of atorney',
      evidenceQuote: 'A power of attorney shall be submitted.',
      grounding: 'verified',
      sourceDocumentId: null,
    },
  ],
};

describe('summary review draft', () => {
  it('approves an untouched reading as a plain decision', () => {
    const untouched = approvalBody(detail, draftOf(detail));
    expect(untouched).toEqual({ decision: 'approved' });
    expect(isCorrection(untouched)).toBe(false);
  });

  it('sends only the rows and texts the operator changed, trimmed', () => {
    const draft = draftOf(detail);
    const body = approvalBody(detail, {
      ...draft,
      uz: ' Yoʻl ishlarini nazorat qilish. ',
      criteria: { c1: { criterion: 'Methodology', weight: '35' } },
      documents: { d1: 'Power of attorney' },
    });
    expect(body).toEqual({
      decision: 'approved',
      scopeSummary: {
        en: 'Supervision of road works.',
        uz: 'Yoʻl ishlarini nazorat qilish.',
        ru: 'Надзор.',
      },
      criteria: [{ id: 'c1', criterion: 'Methodology', weightPercent: 35 }],
      documents: [{ id: 'd1', name: 'Power of attorney' }],
    });
    expect(isCorrection(body)).toBe(true);
  });

  it('reads weights: empty is none, a comma is a decimal point, out of range is refused', () => {
    expect(parseWeight('')).toBeNull();
    expect(parseWeight('12,5')).toBe(12.5);
    expect(parseWeight('101')).toBeUndefined();
    expect(parseWeight('ten')).toBeUndefined();
  });

  it('names what blocks saving a correction', () => {
    const draft = draftOf(detail);
    expect(draftProblem(draft)).toBe('emptySummary');
    const filled = { ...draft, uz: 'Nazorat.' };
    expect(draftProblem(filled)).toBeNull();
    expect(draftProblem({ ...filled, documents: { d1: ' ' } })).toBe('emptyRow');
    expect(
      draftProblem({ ...filled, criteria: { c1: { criterion: 'Methodology', weight: '-3' } } }),
    ).toBe('badWeight');
  });
});
