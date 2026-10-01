import { describe, expect, it } from 'vitest';

import { EMPTY_TENDER_QUERY, updateTenderQuery } from './filters';
import { effectiveSort, listModeHref, listModeOf } from './list-modes';

describe('list modes', () => {
  it('names the list a state shows', () => {
    expect(listModeOf(EMPTY_TENDER_QUERY)).toBe('focus');
    expect(listModeOf({ ...EMPTY_TENDER_QUERY, focus: false })).toBe('archive');
    expect(listModeOf({ ...EMPTY_TENDER_QUERY, focus: false, view: 'job_board' })).toBe(
      'job_board',
    );
  });

  it('keeps the search and the sector on the way into a view, drops what the view fixes', () => {
    const archive = updateTenderQuery(EMPTY_TENDER_QUERY, {
      focus: false,
      q: 'audit',
      sector: ['finance'],
      stage: ['closed'],
      sort: 'value',
    });
    expect(listModeHref(archive, 'forecasting')).toBe(
      '/tenders?q=audit&sector=finance&view=forecasting',
    );
    expect(listModeHref(archive, 'job_board')).toBe(
      '/tenders?q=audit&sector=finance&view=job_board',
    );
  });

  it('drops the status and, for the job board, the eligibility the mode fixes', () => {
    const archive = updateTenderQuery(EMPTY_TENDER_QUERY, {
      focus: false,
      status: ['closed'],
      eligibility: 'organisation',
      language: ['English'],
    });
    expect(listModeHref(archive, 'focus')).toBe(
      '/tenders?eligibility=organisation&language=English',
    );
    expect(listModeHref(archive, 'job_board')).toBe('/tenders?language=English&view=job_board');
    expect(listModeHref(archive, 'forecasting')).toBe(
      '/tenders?eligibility=organisation&language=English&view=forecasting',
    );
  });

  it('orders a view its own way until another order is chosen', () => {
    const board = { ...EMPTY_TENDER_QUERY, focus: false, view: 'job_board' as const };
    expect(effectiveSort(board)).toBe('deadline');
    expect(effectiveSort({ ...board, q: 'audit' })).toBe('deadline');
    expect(effectiveSort({ ...board, sort: 'value' })).toBe('value');
    expect(effectiveSort({ ...EMPTY_TENDER_QUERY, q: 'audit' })).toBe('relevance');
    expect(effectiveSort(EMPTY_TENDER_QUERY)).toBe('published');
  });

  it('leaves a view for the feed or the archive', () => {
    const board = { ...EMPTY_TENDER_QUERY, focus: false, view: 'job_board' as const };
    expect(listModeHref(board, 'focus')).toBe('/tenders');
    expect(listModeHref(board, 'archive')).toBe('/tenders?focus=false');
  });
});
