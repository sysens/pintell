import { tenderListItemSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { toTenderListItem, withCurrentStage } from './notice-list.js';
import { cacheKeyOf, countryList, httpUrlOrNull, isUuid, moneyOrNull, slugOrNull } from './wire.js';
import { listRow } from './testing/fixtures.js';

const now = new Date('2026-09-24T08:00:00.000Z');

describe('wire guards', () => {
  it('sends only http(s) URLs', () => {
    expect(httpUrlOrNull('https://example.org/tor.pdf')).toBe('https://example.org/tor.pdf');
    expect(httpUrlOrNull('javascript:alert(1)')).toBeNull();
    expect(httpUrlOrNull('www.pmu.uz')).toBeNull();
    expect(httpUrlOrNull(null)).toBeNull();
  });

  it('builds money only from an ISO code and a finite amount', () => {
    expect(moneyOrNull('1250.50', 'usd')).toEqual({ amount: 1250.5, currency: 'USD' });
    expect(moneyOrNull('1000', 'Kyrgyzstan Som')).toBeNull();
    expect(moneyOrNull(null, 'USD')).toBeNull();
    expect(moneyOrNull('n/a', 'USD')).toBeNull();
  });

  it('lists the primary country first, without blanks or case duplicates', () => {
    expect(countryList('Uzbekistan', ['Tajikistan', 'uzbekistan', ''])).toEqual([
      'Uzbekistan',
      'Tajikistan',
    ]);
  });

  it('keeps slugs the contract accepts and document ids that can name a row', () => {
    expect(slugOrNull('pearl-construction-ltd')).toBe('pearl-construction-ltd');
    expect(slugOrNull('Pearl Construction')).toBeNull();
    expect(isUuid('0190a5f4-7b2c-7d3e-8f41-2a6b9c0d1e2f')).toBe(true);
    expect(isUuid('doc_1')).toBe(false);
  });

  it('turns a validated query into a cache key without undefined members', () => {
    expect(
      cacheKeyOf({ q: undefined, country: ['Uzbekistan'], page: 2, hasDocuments: true }),
    ).toEqual({
      country: ['Uzbekistan'],
      page: 2,
      hasDocuments: true,
    });
  });
});

describe('toTenderListItem', () => {
  it('maps a row onto the contract, deadline from the stored instant', () => {
    const item = toTenderListItem(listRow(), now);
    expect(tenderListItemSchema.parse(item)).toEqual(item);
    expect(item).toMatchObject({
      stage: 'open',
      countries: ['Uzbekistan', 'Tajikistan'],
      projectAmount: { amount: 25_000_000, currency: 'USD' },
      deadline: {
        at: '2026-10-01T12:00:00.000Z',
        date: '2026-10-01',
        localTime: '17:00',
        timezone: 'Asia/Tashkent',
        precision: 'exact',
      },
    });
  });

  it('derives the stage from the notice type and deadline instant', () => {
    expect(
      toTenderListItem(listRow({ deadlineAt: new Date('2026-09-01T00:00:00Z') }), now).stage,
    ).toBe('closed');
    expect(toTenderListItem(listRow({ deadlineAt: null }), now).stage).toBe('information');
    expect(toTenderListItem(listRow({ noticeType: 'Contract Award' }), now).stage).toBe('awarded');
  });

  it('never sends a subcategory or audience outside Consulting', () => {
    const item = toTenderListItem(listRow({ category: 'it' }), now);
    expect(item.subcategory).toBeNull();
    expect(item.audience).toBeNull();
  });

  it('re-derives the stage of a cached row for the current instant', () => {
    const cached = toTenderListItem(listRow(), now);
    expect(withCurrentStage(cached, new Date('2026-10-02T00:00:00.000Z')).stage).toBe('closed');
  });

  it('shows a tender its issuer closed before the deadline as closed, also from the cache', () => {
    const closed = toTenderListItem(listRow({ noticeStatus: 'Closed' }), now);
    expect(toTenderListItem(listRow(), now).stage).toBe('open');
    expect(closed.stage).toBe('closed');
    expect(toTenderListItem(listRow({ noticeStatus: 'Cancelled' }), now).stage).toBe('closed');
    // The cached item has no status any more; its stage must not reopen.
    expect(withCurrentStage(closed, now).stage).toBe('closed');
  });
});
