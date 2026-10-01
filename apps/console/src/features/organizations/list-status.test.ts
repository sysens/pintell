import { describe, expect, it } from 'vitest';

import {
  CLEARED_FILTERS,
  effectiveStatus,
  isFiltered,
  isReviewQueue,
  listParams,
} from './list-status';

describe('organization list status', () => {
  it('opens on the review queue', () => {
    expect(effectiveStatus({})).toBe('pending');
    expect(listParams({})).toMatchObject({ status: 'pending' });
    expect(isReviewQueue({})).toBe(true);
  });

  it('lands the dashboard shortcut on the same view as the plain list', () => {
    const plain = {};
    const shortcut = { status: 'pending' } as const;
    expect(listParams(shortcut)).toEqual(listParams(plain));
    expect(isFiltered(shortcut)).toBe(isFiltered(plain));
    expect(isReviewQueue(shortcut)).toBe(isReviewQueue(plain));
  });

  it('offers "Clear filters" on the queue, and clearing lists every organization', () => {
    expect(isFiltered({})).toBe(true);
    const cleared = { ...CLEARED_FILTERS };
    expect(listParams(cleared)).toMatchObject({ status: undefined, plan: undefined, q: undefined });
    expect(isFiltered(cleared)).toBe(false);
    expect(isReviewQueue(cleared)).toBe(false);
  });

  it('keeps a chosen status, plan and text and the page', () => {
    const filters = { status: 'rejected', plan: 'standard', q: 'acme', page: 2 } as const;
    expect(listParams(filters)).toEqual({
      status: 'rejected',
      plan: 'standard',
      q: 'acme',
      page: 2,
    });
    expect(isFiltered({ status: 'all', plan: 'trial' })).toBe(true);
    expect(isReviewQueue({ q: 'acme' })).toBe(false);
  });

  it('filters companies or experts, and clearing lifts it', () => {
    expect(listParams({ status: 'all', type: 'expert' })).toMatchObject({
      status: undefined,
      accountType: 'expert',
    });
    expect(isFiltered({ status: 'all', type: 'company' })).toBe(true);
    expect(isReviewQueue({ type: 'expert' })).toBe(false);
    expect(listParams({ ...CLEARED_FILTERS }).accountType).toBeUndefined();
  });

  it('asks for the chosen page size without counting it as a filter', () => {
    expect(listParams({ size: 50 })).toMatchObject({ status: 'pending', pageSize: 50 });
    expect(isFiltered({ status: 'all', size: 50 })).toBe(false);
  });
});
