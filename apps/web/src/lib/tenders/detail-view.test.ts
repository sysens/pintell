import { describe, expect, it } from 'vitest';

import { similarTendersQuery, tenderTimeline } from './detail-view';
import { EMPTY_TENDER_QUERY } from './filters';

const BASE = {
  stage: 'open',
  publishedOn: '2026-09-20',
  clarificationDate: null,
  deadlineDate: '2026-10-30',
  awardDate: null,
  today: '2026-09-25',
} as const;

describe('tenderTimeline', () => {
  it('marks only publication done while a tender is open', () => {
    const view = tenderTimeline(BASE);
    expect(view?.steps.map((step) => [step.key, step.done])).toEqual([
      ['published', true],
      ['deadline', false],
      ['award', false],
    ]);
    expect(view?.completed).toBe(1);
  });

  it('marks the deadline passed once bidding is closed', () => {
    expect(tenderTimeline({ ...BASE, stage: 'closed' })?.completed).toBe(2);
  });

  it('completes every step on an award notice, with its date', () => {
    const view = tenderTimeline({ ...BASE, stage: 'awarded', awardDate: '2026-12-01' });
    expect(view?.completed).toBe(3);
    expect(view?.steps.at(-1)).toEqual({ key: 'award', date: '2026-12-01', done: true });
  });

  it('keeps steps without a published date, so a missing deadline is visible', () => {
    const view = tenderTimeline({ ...BASE, deadlineDate: null });
    expect(view?.steps[1]).toEqual({ key: 'deadline', date: null, done: false });
  });

  it('has no award step on an information notice', () => {
    const view = tenderTimeline({ ...BASE, stage: 'information' });
    expect(view?.steps.map((step) => step.key)).toEqual(['published', 'deadline']);
  });

  it('puts the questions deadline before the submission deadline, passed once its day is over', () => {
    const coming = tenderTimeline({ ...BASE, clarificationDate: '2026-09-29' });
    expect(coming?.steps.map((step) => [step.key, step.done])).toEqual([
      ['published', true],
      ['clarification', false],
      ['deadline', false],
      ['award', false],
    ]);
    const passed = tenderTimeline({ ...BASE, clarificationDate: '2026-09-22' });
    expect(passed?.completed).toBe(2);
  });

  it('is left out when it would say nothing', () => {
    expect(tenderTimeline({ ...BASE, stage: 'information', deadlineDate: null })).toBeNull();
    expect(tenderTimeline({ ...BASE, publishedOn: null, deadlineDate: null })).toBeNull();
  });
});

describe('similarTendersQuery', () => {
  it('lists open tenders of the same country and sector across the archive', () => {
    expect(
      similarTendersQuery({ countries: ['Uzbekistan', 'Tajikistan'], category: 'construction' }),
    ).toEqual({
      ...EMPTY_TENDER_QUERY,
      focus: false,
      stage: ['open'],
      country: ['Uzbekistan'],
      category: ['construction'],
    });
  });

  it('drops a sector nobody searches for and a missing country', () => {
    const query = similarTendersQuery({ countries: [], category: 'unknown' });
    expect(query.country).toEqual([]);
    expect(query.category).toEqual([]);
  });
});
