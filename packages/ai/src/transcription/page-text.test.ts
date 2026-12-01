import { describe, expect, it } from 'vitest';

import { illegibleMarks, parsePages } from './page-text.js';
import { pageMarker } from './transcription-prompt.js';

function answer(...pages: (readonly [number, string])[]): string {
  return pages.map(([page, text]) => `${pageMarker(page)}\n${text}`).join('\n');
}

describe('parsePages', () => {
  it('splits an answer into its pages', () => {
    const parsed = parsePages(
      answer([1, 'Terms of Reference'], [2, 'Key experts\nTeam Leader']),
      2,
    );
    expect([...parsed.pages]).toEqual([
      [1, 'Terms of Reference'],
      [2, 'Key experts\nTeam Leader'],
    ]);
    expect(parsed.missing).toEqual([]);
  });

  it('reports a page the answer does not open, and never fills it in', () => {
    const parsed = parsePages(answer([1, 'Cover'], [3, 'Annex']), 4);
    expect([...parsed.pages.keys()]).toEqual([1, 3]);
    expect(parsed.missing).toEqual([2, 4]);
  });

  it('keeps a page without readable text as an empty page, not a missing one', () => {
    const parsed = parsePages(answer([1, '[no text]'], [2, 'Team Leader']), 2);
    expect(parsed.pages.get(1)).toBe('');
    expect(parsed.missing).toEqual([]);
  });

  it('appends misnumbered text to the page before it instead of dropping it', () => {
    const parsed = parsePages(
      answer([1, 'first'], [9, 'beyond the PDF'], [1, 'numbered twice']),
      1,
    );
    expect(parsed.pages.get(1)).toBe('first\nbeyond the PDF\nnumbered twice');
  });

  it('drops the last page of an answer that was cut off', () => {
    const parsed = parsePages(answer([1, 'whole'], [2, 'half a pa']), 3, { cutOff: true });
    expect([...parsed.pages]).toEqual([[1, 'whole']]);
    expect(parsed.missing).toEqual([2, 3]);
  });

  it('takes a one-page answer without its marker as that page', () => {
    expect(parsePages('Terms of Reference', 1).pages.get(1)).toBe('Terms of Reference');
    // With more pages nothing says where one ends: none is taken.
    expect(parsePages('Terms of Reference', 2).missing).toEqual([1, 2]);
  });

  it('leaves out a printed page number by the page’s number in the document', () => {
    const answered = answer([1, 'за последние 10\n\n6'], [2, 'лет; опыт участия\n\n7']);
    // Pages 6 and 7 of the document, sent as a PDF of their own.
    expect([...parsePages(answered, 2, { firstPage: 6 }).pages]).toEqual([
      [1, 'за последние 10'],
      [2, 'лет; опыт участия'],
    ]);
    // Read as the document's first two pages, the same lines are no page numbers of theirs.
    expect(parsePages(answered, 2).pages.get(1)).toBe('за последние 10\n\n6');
    // A page with nothing but its number has no text.
    expect(parsePages(answer([1, '[no text]\n4']), 1, { firstPage: 4 }).pages.get(1)).toBe('');
  });

  it('only reads a marker that stands alone on its line', () => {
    const parsed = parsePages(`${pageMarker(1)}\nSee ${pageMarker(2)} for details`, 2);
    expect(parsed.pages.get(1)).toBe(`See ${pageMarker(2)} for details`);
    expect(parsed.missing).toEqual([2]);
  });
});

describe('illegibleMarks', () => {
  it('counts the places marked as unreadable', () => {
    expect(illegibleMarks('at least [illegible] years and [illegible] projects')).toBe(2);
    expect(illegibleMarks('at least 10 years')).toBe(0);
  });
});
