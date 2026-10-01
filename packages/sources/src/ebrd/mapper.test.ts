import { readFileSync } from 'node:fs';

import { OPPORTUNITY_NOTICE_TYPES } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { parseHtml } from '../html/dom.js';
import { listingHash } from '../shared/hash.js';
import { PLAIN_COUNTRY_CONTEXT } from '../shared/text.js';
import { type EbrdDetail, parseEbrdDetail } from './detail-parser.js';
import { type EbrdRow, ebrdListingValues, parseEbrdListing } from './listing-parser.js';
import { ebrdDisplayId, ebrdNoticeId, mapEbrdNotice, parseClosingSort } from './mapper.js';

const fixture = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8');
const [OPEN_ROW] = parseEbrdListing(parseHtml(fixture('listing.html')));
const DETAIL = parseEbrdDetail(fixture('detail.html'));
const NOTICE_URL = 'https://ecepp.ebrd.com/delta/viewNotice.html?displayNoticeId=46391118';

function map(row: Partial<EbrdRow> = {}, detail: Partial<EbrdDetail> = {}) {
  if (OPEN_ROW === undefined) {
    throw new Error('fixture has no rows');
  }
  return mapEbrdNotice(
    { ...OPEN_ROW, ...row },
    { ...DETAIL, ...detail },
    {
      countries: PLAIN_COUNTRY_CONTEXT,
      noticeUrl: NOTICE_URL,
    },
  );
}

describe('parseClosingSort', () => {
  it('splits the UK sort key', () => {
    expect(parseClosingSort('202601151000')).toEqual({ date: '2026-01-15', clock: '10:00' });
  });

  it('reads a midnight key as a date with no clock stated', () => {
    expect(parseClosingSort('202601150000')).toEqual({ date: '2026-01-15', clock: '' });
  });

  it('returns nothing for an unusable key', () => {
    expect(parseClosingSort('0')).toEqual({ date: null, clock: '' });
    expect(parseClosingSort('')).toEqual({ date: null, clock: '' });
    expect(parseClosingSort('202613011000')).toEqual({ date: null, clock: '' });
  });
});

describe('mapEbrdNotice', () => {
  it('joins the shared vocabulary under its own id', () => {
    const notice = map();
    expect(notice).toMatchObject({
      id: 'EBRD-46391118',
      source: 'ebrd',
      noticeType: 'Invitation for Bids',
      country: 'Uzbekistan',
      countries: ['Uzbekistan'],
      bidReference: '46390997',
      projectId: '55401',
      sourceUrl: NOTICE_URL,
    });
    expect(OPPORTUNITY_NOTICE_TYPES).toContain(notice?.noticeType);
    expect(ebrdDisplayId(ebrdNoticeId('46391118'))).toBe('46391118');
  });

  it('keeps a non-opportunity type as its own label, out of the feed', () => {
    expect(map({}, { noticeType: 'Contract Award Notice' })?.noticeType).toBe(
      'Contract Award Notice',
    );
  });

  it('states the direction ECEPP gives in "Type of Procurement"', () => {
    expect(map()?.categoryHint).toEqual({
      category: 'construction',
      rationale: "ECEPP 'Type of Procurement' = 'Works'",
    });
    expect(map({}, { typeOfProcurement: 'Consultancy' })?.categoryHint?.category).toBe(
      'consulting',
    );
    // Unlabelled: left to the keyword classifier rather than guessed here.
    expect(map({}, { typeOfProcurement: '' })?.categoryHint).toBeNull();
  });

  it('states UK time for the deadline, whatever the country', () => {
    expect(map()).toMatchObject({
      deadlineDate: '2026-01-15',
      deadlineTimeRaw: '10:00',
      deadlineTimeZoneHint: 'Europe/London',
    });
    // A summer key is still London time (BST); converting it is the domain's job.
    expect(map({ closingSort: '202607151000' })).toMatchObject({
      deadlineDate: '2026-07-15',
      deadlineTimeRaw: '10:00',
    });
  });

  it('falls back to the title prefix for the country, and keeps "Regional" out', () => {
    expect(map({}, { country: '' })?.country).toBe('Uzbekistan');
    expect(map({}, { country: 'Regional' })).toMatchObject({ country: '', countries: [] });
  });

  it('composes a labelled body with the tender-documents link', () => {
    const notice = map();
    expect(notice?.bodyText).toContain('Type of procurement: Works');
    expect(notice?.bodyText).toContain(
      'Tender documents: https://ecepp.ebrd.com/respond/82G9625299',
    );
    expect(notice?.contact).toMatchObject({ name: 'Aziz Karimov', email: 'piu@example.uz' });
    expect(notice?.noticeDate).toBe('2026-09-10');
  });

  it('hashes the listing row for the fetch decision', () => {
    if (OPEN_ROW === undefined) {
      throw new Error('fixture has no rows');
    }
    expect(map()?.listingHash).toBe(listingHash(ebrdListingValues(OPEN_ROW)));
  });

  it('declines a row without an id', () => {
    expect(map({ displayId: '' })).toBeNull();
  });
});
