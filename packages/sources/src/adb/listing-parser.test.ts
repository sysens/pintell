import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { parseHtml } from '../html/dom.js';
import { listingHash } from '../shared/hash.js';
import { readFormState, replayForm } from './form-state.js';
import {
  csrnListingValues,
  nextPageEvent,
  parseListingRows,
  resultsTotal,
} from './listing-parser.js';

const LISTING = readFileSync(new URL('./__fixtures__/listing.html', import.meta.url), 'utf8');
const PAGE_URL = 'https://selfservice.adb.org/OA_HTML/OA.jsp?OAFunc=XXCRS_CSRN_HOME_PAGE';

describe('parseListingRows', () => {
  it('reads every column the sync needs', () => {
    const { rows, dropped } = parseListingRows(parseHtml(LISTING));

    expect(dropped).toBe(0);
    expect(rows.map((row) => row.csrnId)).toEqual(['120545', '123835']);
    expect(rows[0]).toMatchObject({
      projectId: '54045-001',
      projectUrl: 'https://www.adb.org/projects/54045-001/main',
      consultantType: 'Individual',
      published: '09-May-2026',
      deadline: '15-Sep-2026 11:59 PM',
      engagementMonths: '3.2',
    });
    // The title attribute holds the untruncated string.
    expect(rows[0]?.title).toContain('Campus Safety');
    expect(rows[0]?.tokens.rowId).toBe('CsrnHomeAM.CsrnResultVO1120545OeK74Aag');
  });

  it('drops a row whose id cannot be read rather than guessing', () => {
    const broken = LISTING.replace('CsrnResultVO1120545OeK74Aag', 'CsrnResultVO1oops');
    const { rows, dropped } = parseListingRows(parseHtml(broken));

    expect(dropped).toBe(1);
    expect(rows.map((row) => row.csrnId)).toEqual(['123835']);
  });

  it('keeps the per-session tokens out of the listing hash', () => {
    const [first] = parseListingRows(parseHtml(LISTING)).rows;
    const values = first === undefined ? {} : csrnListingValues(first);

    expect(Object.keys(values)).not.toContain('tokens');
    expect(JSON.stringify(values)).not.toContain('OeK74Aag');
    const again = parseListingRows(parseHtml(LISTING)).rows[0];
    expect(listingHash(values)).toBe(
      listingHash(again === undefined ? {} : csrnListingValues(again)),
    );
  });
});

describe('pagination', () => {
  it('reads the "Next 25" postback off the link', () => {
    expect(nextPageEvent(parseHtml(LISTING))).toMatchObject({
      event: 'goto',
      source: 'atResults',
      value: '26jWlMBqlN',
      size: '25hPmHNcoe',
    });
  });

  it('has no next page when the link is gone', () => {
    const last = LISTING.replace('title="Next 25"', 'title="Something else"');
    expect(nextPageEvent(parseHtml(last))).toBeNull();
  });

  it("reads the results' own total, which the filter label's count lags", () => {
    const paged = parseHtml(
      '<select><option>1 - 25 of 76</option><option>51 - 75 of 76</option><option>76 - 76 of 76</option></select>',
    );
    // The filter label said 73 for this search; the results said 76, and 76 is what the walk found.
    expect(resultsTotal(paged)).toBe(76);
    expect(resultsTotal(parseHtml('<table><tr><td>one page</td></tr></table>'))).toBeNull();
  });
});

describe('form replay', () => {
  it('sends what a browser sends, with the event layered on top', () => {
    const state = readFormState(parseHtml(LISTING), PAGE_URL);
    const fields = new Map(replayForm(state, { event: 'goto', value: '26jWlMBqlN' }));

    expect(state.action).toBe(
      'https://selfservice.adb.org/OA_HTML/OA.jsp?page=/adb/CsrnHomePG&_ti=1',
    );
    expect(fields.get('_FORM')).toBe('DefaultFormName');
    expect(fields.get('FORM_MAC_LIST')).toBe('_FORM,event,source');
    expect(fields.get('event')).toBe('goto');
    // An unticked box is absent, a submit button unclicked is absent.
    expect(fields.has('mcbChkType_0__1')).toBe(false);
    expect(fields.has('GoButton')).toBe(false);
    // A select sends its selected option, a textarea its text.
    expect(fields.get('atResults:range')).toBe('25');
    expect(fields.get('note')).toBe('kept as typed');
  });

  it('can drop a control the next search must not carry over', () => {
    const state = readFormState(parseHtml(LISTING), PAGE_URL);
    expect(new Map(replayForm(state, {}, ['_FORM'])).has('_FORM')).toBe(false);
  });

  it('refuses a page with no form to replay', () => {
    expect(() => readFormState(parseHtml('<p>no form</p>'), PAGE_URL)).toThrow(
      /no submittable form/u,
    );
  });
});
