import { urlKey } from '@pintell/documents/fetch';
import { describe, expect, it } from 'vitest';

import { moreSpecific, noticeLinks, registration, scheduleFetches } from './document-links.js';

describe('noticeLinks', () => {
  it('finds a ToR linked as words, keeping the URL the flattener used to drop', () => {
    const body =
      '<p>The detailed <a href="https://drive.google.com/file/d/abcdefghijk123/view">Terms of Reference (TOR)</a> for the assignment are attached.</p>';
    const [link] = noticeLinks(body);
    expect(link?.kind).toBe('tor');
    expect(link?.url).toBe('https://drive.google.com/file/d/abcdefghijk123/view');
    expect(link?.urlHash).toBe(urlKey('https://drive.google.com/file/d/abcdefghijk123/view'));
  });

  it('registers a URL once, under its most specific reading', () => {
    const body =
      '<p>See https://borrower.test/docs/tor.pdf for details.</p>' +
      '<p>The Terms of Reference can be found at the following link: https://borrower.test/docs/tor.pdf</p>';
    const links = noticeLinks(body);
    expect(links).toHaveLength(1);
    expect(links[0]?.kind).toBe('tor');
  });

  it("records a site's home page as a reference link, never a document to fetch", () => {
    const links = noticeLinks(
      '<p>See the PPP Monitor https://www.pppmonitor.adb.org/https://www.pppmonitor.adb.org/www.adb.</p>',
    );
    expect(links).toMatchObject([
      { url: 'https://www.pppmonitor.adb.org/', kind: 'reference_link' },
    ]);
  });

  it('finds nothing in a body without links', () => {
    expect(noticeLinks('<p>Expressions of interest must be delivered in person.</p>')).toEqual([]);
  });
});

describe('registration', () => {
  it('normalises the URL and refuses text that is not one', () => {
    expect(
      registration('HTTPS://Docs.Test/a.pdf#page=2', 'bidding', 'Bidding documents'),
    ).toMatchObject({
      url: 'https://docs.test/a.pdf',
      kind: 'bidding',
      context: 'Bidding documents',
    });
    expect(registration('not a url', 'other', null)).toBeNull();
  });

  it('keeps the more specific of two kinds', () => {
    expect(moreSpecific('other', 'tor')).toBe('tor');
    expect(moreSpecific('tor', 'other')).toBe('tor');
    expect(moreSpecific('project_doc', 'esrs')).toBe('esrs');
  });
});

describe('scheduleFetches', () => {
  it('spaces requests to one host by the politeness delay and leaves other hosts alone', () => {
    const scheduled = scheduleFetches(
      [
        { id: 'a', url: 'https://one.test/1.pdf' },
        { id: 'b', url: 'https://one.test/2.pdf' },
        { id: 'c', url: 'https://two.test/1.pdf' },
        { id: 'd', url: 'https://ONE.test/3.pdf' },
      ],
      1500,
    );
    expect(scheduled).toEqual([
      { documentId: 'a', delayMs: 0 },
      { documentId: 'b', delayMs: 1500 },
      { documentId: 'c', delayMs: 0 },
      { documentId: 'd', delayMs: 3000 },
    ]);
  });
});
