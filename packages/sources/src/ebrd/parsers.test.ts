import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { parseHtml } from '../html/dom.js';
import { isEbrdNoticePage, parseEbrdDetail } from './detail-parser.js';
import { isEbrdListingPage, parseEbrdListing } from './listing-parser.js';

const fixture = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8');

describe('parseEbrdListing', () => {
  it('reads each row by column', () => {
    const rows = parseEbrdListing(parseHtml(fixture('listing.html')));

    expect(rows.map((row) => row.displayId)).toEqual(['46391118', '40000001', '46400002']);
    expect(rows[0]).toMatchObject({
      state: 'Open',
      noticeType: 'Invitation For Tenders Single',
      closingSort: '202601151000',
      publishedSort: '202609100900',
      title: 'Uzbekistan: Rehabilitation of water supply',
    });
    // "UK Time" is stripped from the display strings.
    expect(rows[0]?.closing).toBe('15/01/2026 10:00');
  });

  it('skips rows that are not notices', () => {
    const html = fixture('listing.html').replace(
      '<tbody>',
      '<tbody><tr><td>Header-ish</td><td>1</td></tr><tr><td>no link</td><td></td><td></td><td></td><td></td><td></td></tr>',
    );
    expect(parseEbrdListing(parseHtml(html))).toHaveLength(3);
  });

  it('knows a page without the notice table is not the listing', () => {
    expect(isEbrdListingPage(parseHtml(fixture('listing.html')))).toBe(true);
    expect(isEbrdListingPage(parseHtml('<html><body>Service unavailable</body></html>'))).toBe(
      false,
    );
  });
});

describe('parseEbrdDetail', () => {
  it('reads the labelled fields', () => {
    expect(parseEbrdDetail(fixture('detail.html'))).toMatchObject({
      projectName: 'Bukhara Water',
      projectId: '55401',
      country: 'Uzbekistan',
      clientName: 'Republic of Uzbekistan (SUE)',
      eceppId: '46390997',
      typeOfProcurement: 'Works',
      method: 'Open Tender Single Stage',
      noticeType: 'Invitation For Tenders Single',
      publicationDate: '10/09/2026 09:00',
      contactName: 'Aziz Karimov',
      contactEmail: 'piu@example.uz',
      respondUrl: 'https://ecepp.ebrd.com/respond/82G9625299',
    });
  });

  it('trims the closing value of the prose that runs on after it', () => {
    expect(parseEbrdDetail(fixture('detail.html')).closingDate).toBe('15/01/2026 10:00');
  });

  it('never reads a label out of a script', () => {
    // The fixture's script says "Country: Nowhere"; only rendered text counts.
    expect(parseEbrdDetail(fixture('detail.html')).country).toBe('Uzbekistan');
  });

  it('recognises a page that is not a notice at all', () => {
    const detail = parseEbrdDetail('<html><body>Please sign in</body></html>');
    expect(isEbrdNoticePage(detail)).toBe(false);
    expect(isEbrdNoticePage(parseEbrdDetail(fixture('detail.html')))).toBe(true);
  });
});
