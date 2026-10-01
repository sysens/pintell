import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { parseEbrdDetail } from './detail-parser.js';
import {
  accessOpportunityUrl,
  eceppUrl,
  eceppLocation,
  opportunityRowIndex,
} from './opportunity-page.js';

const url = 'https://ecepp.ebrd.com/delta/viewNotice.html?displayNoticeId=46391118';
const detail = parseEbrdDetail(
  readFileSync(new URL('./__fixtures__/detail.html', import.meta.url), 'utf8'),
);
const row = (name: string, id: string): string =>
  `<tr><td>${id}</td><td><a href="exercise.html">${name}</a></td></tr>`;

describe('ECEPP opportunity destinations', () => {
  it('keeps public ids but removes session and CSRF tokens from diagnostics', () => {
    expect(
      eceppLocation(
        'https://ecepp.ebrd.com/delta/view.html?id=123&OWASP-CSRFTOKEN=secret&token=private',
      ),
    ).toBe('https://ecepp.ebrd.com/delta/view.html?id=123');
  });
  it('resolves repeated Access Opportunity buttons from the notice', () => {
    const link = '<a href="respondToNotice.html?noticeId=46391118">Access Opportunity</a>';
    expect(accessOpportunityUrl(link + link, url)).toBe(
      'https://ecepp.ebrd.com/delta/respondToNotice.html?noticeId=46391118',
    );
  });

  it.each([
    'https://evil.example/login',
    'https://ecepp.ebrd.com:444/login',
    'http://ecepp.ebrd.com/login',
    'https://user:secret@ecepp.ebrd.com/login',
    'javascript:alert(1)',
  ])('rejects unsafe destinations: %s', (href) => {
    expect(() => eceppUrl(href, url)).toThrow(/unsafe/u);
  });

  it('refuses unavailable or conflicting buttons', () => {
    expect(() => accessOpportunityUrl('<p>Closed for response</p>', url)).toThrow(/missing/u);
    expect(() =>
      accessOpportunityUrl(
        '<a href="a.html">Access Opportunity</a><a href="b.html">Access Opportunity</a>',
        url,
      ),
    ).toThrow(/ambiguous/u);
  });
});

describe('ECEPP opportunity table matching', () => {
  it('finds the exercise by its whole name, tolerating whitespace and case', () => {
    const html = `<table>${row('Other tender', '1')}${row(' REHABILITATION   of water supply ', '')}</table>`;
    expect(opportunityRowIndex(html, detail)).toBe(1);
  });

  it('uses the exercise id to distinguish notices with the same name', () => {
    const html = `<table>${row(detail.exerciseName, '1')}${row(detail.exerciseName, detail.eceppId)}</table>`;
    expect(opportunityRowIndex(html, detail)).toBe(1);
  });

  it('never chooses the first of duplicate names or a substring match', () => {
    expect(() =>
      opportunityRowIndex(
        `<table>${row(detail.exerciseName, '')}${row(detail.exerciseName, '')}</table>`,
        detail,
      ),
    ).toThrow(/ambiguous/u);
    expect(() =>
      opportunityRowIndex(`<table>${row(`${detail.exerciseName} phase 2`, '')}</table>`, detail),
    ).toThrow(/missing/u);
  });
});
