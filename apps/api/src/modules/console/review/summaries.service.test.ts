import { reviewSummaryBodySchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  actor,
  AuditRecorder,
  CacheRecorder,
  FakeTransactions,
  NOW,
} from '../testing/console-fakes.js';
import type { ReadingItemRow, SummaryReview, SummaryRow } from './summaries.repository.js';
import { SummariesService, type SummaryStore } from './summaries.service.js';

const CRITERION = 'c0000000-0000-4000-8000-000000000001';
const DOCUMENT = 'e0000000-0000-4000-8000-000000000001';

const pending: SummaryRow = {
  noticeId: 'OP00312345',
  noticeTitle: 'Supervision consultant',
  noticeCountry: 'Uzbekistan',
  noticeDeadlineDate: '2026-10-01',
  scopeSummary: 'Supervision of road works.',
  scopeSummaryUz: 'Yo‘l ishlarini nazorat qilish.',
  scopeSummaryRu: null,
  extractionConfidence: 0.55,
  reviewStatus: 'pending',
  reviewedAt: null,
  reviewNote: null,
  reviewerId: null,
  reviewerName: null,
  runId: 'a0000000-0000-4000-8000-000000000001',
  criteria: 1,
  documents: 1,
  updatedAt: new Date('2026-09-20T00:00:00Z'),
};

const criterion: ReadingItemRow = {
  id: CRITERION,
  text: 'Methodology',
  weightPercent: 40,
  evidenceQuote: 'Methodology — 40 points',
  grounding: 'verified',
  sourceDocumentId: null,
};
const requiredDocument: ReadingItemRow = {
  id: DOCUMENT,
  text: 'power of atorney',
  weightPercent: null,
  evidenceQuote: 'A power of attorney shall be submitted.',
  grounding: 'verified',
  sourceDocumentId: null,
};

function setup(row: SummaryRow | null = pending) {
  let stored = row;
  const reviews: SummaryReview[] = [];
  const criteria: { id: string; criterion: string }[] = [];
  const documents: { id: string; name: string }[] = [];
  const transactions = new FakeTransactions();
  const store: SummaryStore = {
    transaction: transactions.run,
    list: () => Promise.resolve({ rows: stored === null ? [] : [stored], total: 1 }),
    find: () => Promise.resolve(stored),
    criteria: () => Promise.resolve([criterion]),
    documents: () => Promise.resolve([requiredDocument]),
    review: (_noticeId, review) => {
      reviews.push(review);
      if (stored !== null) {
        stored = {
          ...stored,
          reviewStatus: review.decision,
          reviewNote: review.note,
          reviewedAt: review.at,
          reviewerId: review.reviewerId,
          ...(review.text === null
            ? {}
            : {
                scopeSummary: review.text.en,
                scopeSummaryUz: review.text.uz,
                scopeSummaryRu: review.text.ru,
              }),
        };
      }
      return Promise.resolve();
    },
    correctCriterion: (id, text) => {
      criteria.push({ id, criterion: text });
      return Promise.resolve();
    },
    correctDocument: (id, name) => {
      documents.push({ id, name });
      return Promise.resolve();
    },
  };
  const audit = new AuditRecorder();
  const cache = new CacheRecorder();
  const service = new SummariesService(store, audit, cache);
  return { service, audit, cache, reviews, criteria, documents, transactions };
}

describe('SummariesService', () => {
  it('shows a reading with the rows of its pass', async () => {
    const { service } = setup();
    const detail = await service.detail('OP00312345');
    expect(detail).toMatchObject({
      noticeTitle: 'Supervision consultant',
      scopeSummary: { en: 'Supervision of road works.', ru: null },
      reviewStatus: 'pending',
      criteria: [{ id: CRITERION, criterion: 'Methodology', weightPercent: 40 }],
      documents: [{ id: DOCUMENT, name: 'power of atorney' }],
    });
  });

  it('approves: records the decision, audits it and clears the tender caches', async () => {
    const { service, audit, cache, reviews } = setup();
    const detail = await service.review('OP00312345', { decision: 'approved' }, actor, NOW);
    expect(detail.reviewStatus).toBe('approved');
    expect(reviews).toEqual([
      { decision: 'approved', note: null, reviewerId: 'user_operator', at: NOW, text: null },
    ]);
    expect(audit.actions()).toEqual(['notice_summary.review']);
    expect(audit.entries[0]?.metadata).toMatchObject({
      reviewStatus: { before: 'pending', after: 'approved' },
      scopeSummary: null,
      criteria: [],
    });
    expect(cache.invalidated).toEqual([['tenders']]);
  });

  it('approves with corrections, writing only what changed, and audits before and after', async () => {
    const { service, audit, reviews, criteria, documents } = setup();
    const body = reviewSummaryBodySchema.parse({
      decision: 'approved',
      scopeSummary: {
        en: 'Supervision of road works.',
        uz: 'Yo‘l ishlarini nazorat qilish.',
        ru: 'Надзор за дорожными работами.',
      },
      criteria: [{ id: CRITERION, criterion: 'Methodology', weightPercent: 40 }],
      documents: [{ id: DOCUMENT, name: 'Power of attorney' }],
    });
    await service.review('OP00312345', body, actor, NOW);
    expect(reviews[0]?.text).toEqual(body.scopeSummary);
    expect(criteria).toEqual([]);
    expect(documents).toEqual([{ id: DOCUMENT, name: 'Power of attorney' }]);
    expect(audit.entries[0]?.metadata).toMatchObject({
      scopeSummary: { before: { ru: null }, after: { ru: 'Надзор за дорожными работами.' } },
      documents: [
        {
          id: DOCUMENT,
          before: { name: 'power of atorney' },
          after: { name: 'Power of attorney' },
        },
      ],
    });
  });

  it('refuses a correction of a row that is not part of the reading', async () => {
    const { service, reviews } = setup();
    const error = await service
      .review(
        'OP00312345',
        { decision: 'approved', documents: [{ id: 'e-unknown', name: 'X' }] },
        actor,
        NOW,
      )
      .catch((caught: Error) => caught);
    expect(error).toMatchObject({ code: 'invalid', fields: [{ path: 'documents.0.id' }] });
    expect(reviews).toEqual([]);
  });

  it('rejects with the note, and a repeat of the same decision changes nothing', async () => {
    const { service, audit, cache } = setup();
    const body = { decision: 'rejected' as const, note: 'Summary describes another tender' };
    await service.review('OP00312345', body, actor, NOW);
    await service.review('OP00312345', body, actor, NOW);
    expect(audit.actions()).toEqual(['notice_summary.review']);
    expect(cache.invalidated).toHaveLength(2);
  });

  it('is 404 for a notice without a summary', async () => {
    const { service } = setup(null);
    await expect(service.detail('OP00000001')).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('reviewSummaryBodySchema', () => {
  it('needs a note to reject and accepts corrections only with an approval', () => {
    expect(reviewSummaryBodySchema.safeParse({ decision: 'rejected' }).success).toBe(false);
    expect(
      reviewSummaryBodySchema.safeParse({
        decision: 'rejected',
        note: 'wrong',
        documents: [{ id: DOCUMENT, name: 'x' }],
      }).success,
    ).toBe(false);
  });
});
