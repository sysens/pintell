import { readFileSync } from 'node:fs';

import { OPPORTUNITY_NOTICE_TYPES } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { parseHtml } from '../html/dom.js';
import { listingHash } from '../shared/hash.js';
import { PLAIN_COUNTRY_CONTEXT } from '../shared/text.js';
import { parseAttachments } from './attachments-parser.js';
import type { CsrnRecord } from './csrn-reader.js';
import { type CsrnDetail, parseCsrnDetail } from './detail-parser.js';
import { type CsrnRow, csrnListingValues, parseListingRows } from './listing-parser.js';
import { mapCsrn, parseAdbDeadline, parseBudget } from './mapper.js';

const fixture = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8');
const LISTING_URL = 'https://selfservice.adb.org/OA_HTML/adb/xxcrs/jsp/Csrn.jsp';
const PORTAL_URL = 'https://selfservice.adb.org/OA_HTML/OA.jsp?OAFunc=XXCRS_CSRN_HOME_PAGE';
const TENDERS_URL = 'https://www.adb.org/projects/tenders';

function firstRow(): CsrnRow {
  const [row] = parseListingRows(parseHtml(fixture('listing.html'))).rows;
  if (row === undefined) {
    throw new Error('fixture has no rows');
  }
  return row;
}

function detail(): CsrnDetail {
  const parsed = parseCsrnDetail(parseHtml(fixture('detail.html')));
  if (parsed === null) {
    throw new Error('fixture is not a profile');
  }
  return parsed;
}

/** The fixture profile as a read with no further tabs, as a three-tab CSRN without a ToR table gives. */
function record(overrides: Partial<CsrnDetail> = {}): CsrnRecord {
  return {
    profile: { ...detail(), ...overrides },
    tor: null,
    cost: null,
    dataSheet: null,
    evaluation: null,
    attachments: parseAttachments(parseHtml(fixture('detail.html'))).map((link) => link.attachment),
  };
}

const OPTIONS = {
  countries: PLAIN_COUNTRY_CONTEXT,
  place: null,
  sectors: ['Education'],
  listingUrl: LISTING_URL,
  portalUrl: PORTAL_URL,
  tendersUrl: TENDERS_URL,
};

function map(overrides: Partial<CsrnDetail> = {}, row = firstRow()) {
  return mapCsrn(row, record(overrides), OPTIONS);
}

describe('parseAdbDeadline', () => {
  it('splits the date from the Manila clock', () => {
    expect(parseAdbDeadline('15-Sep-2026 11:59 PM')).toEqual({
      date: '2026-09-15',
      clock: '11:59 PM',
    });
  });

  it('parses a date without a clock, and nothing out of nothing', () => {
    expect(parseAdbDeadline('15-Sep-2026')).toEqual({ date: '2026-09-15', clock: '' });
    expect(parseAdbDeadline('')).toEqual({ date: null, clock: '' });
    expect(parseAdbDeadline('not a date')).toEqual({ date: null, clock: '' });
  });
});

describe('mapCsrn', () => {
  it('joins the shared opportunity vocabulary', () => {
    // The one mapping that decides whether ADB rows reach the feed, extraction and search at all.
    const notice = map();
    expect(notice?.noticeType).toBe('Request for Expression of Interest');
    expect(OPPORTUNITY_NOTICE_TYPES).toContain(notice?.noticeType);
  });

  it('carries the fields a bidder screens on', () => {
    expect(map()).toMatchObject({
      id: 'ADB-CSRN-120545',
      source: 'adb',
      country: 'Vanuatu',
      countries: ['Vanuatu'],
      projectId: '54045-001',
      bidReference: 'CS-15',
      procurementMethodCode: 'ICS',
      procurementMethodName: 'Individual Consultant Selection (ICS)',
      sourceUrl: 'https://www.adb.org/projects/54045-001/main',
      contact: {
        name: 'Sharif Alam',
        email: 'sharif.ul.alam@pmt-vanuatu.com',
        webUrl: 'https://www.adb.org/projects/54045-001/main',
        // The executing agency's, not merely the first one listed.
        country: 'Vanuatu',
      },
    });
  });

  it('states the Manila zone, never the country of assignment', () => {
    // Vanuatu is UTC+11: a country-derived zone would close this tender three hours early.
    expect(map()).toMatchObject({
      deadlineDate: '2026-09-15',
      deadlineTimeRaw: '11:59 PM',
      deadlineTimeZoneHint: 'Asia/Manila',
    });
  });

  it('states category, audience and budget, which the source publishes outright', () => {
    const notice = map();
    expect(notice?.categoryHint?.category).toBe('consulting');
    expect(notice?.audienceHint).toBe('individual');
    expect(notice?.estimatedValue).toEqual({ amount: 28_500, currency: 'USD' });
    expect(map({ consultantType: 'Firm' })?.audienceHint).toBe('firm');
    expect(map({ consultantType: 'Unknown' })?.audienceHint).toBeNull();
  });

  it('keys a signed-post attachment by its CSRN and title, with its role and version', () => {
    expect(map()?.attachments).toEqual([
      {
        title: 'Terms of Reference',
        description: 'TOR for Campus Safety Specialist',
        url: null,
        kind: 'tor',
        sourceKey: 'adb:csrn:120545:Terms of Reference',
        version: '09-May-2026',
      },
    ]);
  });

  it('fills the universal opportunity: current, sectors mapped, portal to apply through', () => {
    const opportunity = map()?.opportunity;
    expect(opportunity).toMatchObject({
      kind: 'current',
      sectorLabels: ['Education'],
      sectors: ['education'],
      budgetType: null,
    });
    const { projectId } = firstRow();
    expect(projectId).not.toBe('');
    expect(opportunity?.details?.applyChannel).toMatchObject({
      kind: 'portal',
      url: `${TENDERS_URL}?searchstax%5Bquery%5D=${projectId}&searchstax%5Bpage%5D=1`,
      deepLink: false,
    });
    expect(opportunity?.details?.positions).toEqual([
      expect.objectContaining({
        title: 'Campus Safety and Risk Management Specialist',
        inputs: '70 Working Days',
        origin: 'national',
      }),
    ]);
  });

  it('hashes the sectors the filter read, so a re-filed notice is rewritten', () => {
    const row = firstRow();
    const other = mapCsrn(row, record(), { ...OPTIONS, sectors: ['Energy'] });
    expect(other?.contentHash).not.toBe(map({}, row)?.contentHash);
  });

  it('composes a labelled body and keeps the page text it came from', () => {
    const notice = map();
    expect(notice?.bodyText).toContain('Country of assignment: Vanuatu');
    expect(notice?.bodyText).toContain('Consulting services budget: USD 28,500');
    expect(notice?.bodyText).toContain('Selection method: Individual Consultant Selection (ICS)');
    expect(notice?.bodyText).toContain('Attachment');
    expect(notice?.bodyText).toContain('Profile page as published');
    expect(notice?.bodyHtml).toContain('<p>Country of assignment: Vanuatu</p>');
  });

  it('hashes the listing row alone for the fetch decision, and everything for the content', () => {
    const row = firstRow();
    const notice = map({}, row);
    expect(notice?.listingHash).toBe(listingHash(csrnListingValues(row)));
    expect(notice?.contentHash).not.toBe(notice?.listingHash);
    expect(map({ statusNote: 'CANCELLED' })?.contentHash).not.toBe(notice?.contentHash);
  });

  it('files the notice where it is placed, whatever the page says', () => {
    const notice = mapCsrn(firstRow(), record(), {
      ...OPTIONS,
      place: { country: 'Uzbekistan', countries: ['Papua New Guinea', 'Uzbekistan'] },
    });
    expect(notice).toMatchObject({
      country: 'Uzbekistan',
      countries: ['Papua New Guinea', 'Uzbekistan'],
    });
  });

  it('declines a row without an id rather than half-mapping it', () => {
    expect(map({}, { ...firstRow(), csrnId: '' })).toBeNull();
  });

  it('falls back to the listing link when a notice has no project page', () => {
    expect(map({}, { ...firstRow(), projectUrl: '' })?.sourceUrl).toBe(LISTING_URL);
  });

  it('reads a budget only when both halves are readable', () => {
    expect(parseBudget('usd', '1,000.50')).toEqual({ amount: 1000.5, currency: 'USD' });
    expect(parseBudget('', '28,500')).toBeNull();
    expect(parseBudget('USD', 'TBD')).toBeNull();
  });
});
