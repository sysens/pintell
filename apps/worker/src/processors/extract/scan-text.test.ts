import { TRANSCRIPTION_GAPS_PREFIX } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { missingPageLine, pageRanges, transcribedText } from './scan-text.js';

const page = (number: number, text: string, illegibleMarks = 0) => ({
  page: number,
  text,
  illegibleMarks,
});

describe('transcribedText', () => {
  it('lays the pages out in order, separated as the PDF extractor separates pages', () => {
    const text = transcribedText(
      { pages: [page(2, 'Key experts'), page(1, 'Terms of Reference')] },
      2,
    );
    expect(text).toMatchObject({
      text: 'Terms of Reference\n\nKey experts',
      truncated: false,
      note: null,
      pagesRead: 2,
      missingPages: [],
    });
  });

  it('marks a page that was not transcribed in the text and names it in the note', () => {
    const text = transcribedText({ pages: [page(1, 'Cover'), page(3, 'Annex')] }, 4);
    expect(text.text).toBe(`Cover\n\n${missingPageLine(2)}\n\nAnnex\n\n${missingPageLine(4)}`);
    expect(text.note).toBe(`${TRANSCRIPTION_GAPS_PREFIX}pages 2, 4 of 4 not read`);
    expect(text).toMatchObject({ pagesRead: 2, missingPages: [2, 4] });
  });

  it('keeps a page without text out of the text, without calling it missing', () => {
    const text = transcribedText({ pages: [page(1, 'Cover'), page(2, ''), page(3, 'Annex')] }, 3);
    expect(text).toMatchObject({ text: 'Cover\n\nAnnex', note: null, pagesRead: 3 });
  });

  it('says where each page stands in the text, leaving out pages without any', () => {
    const pages = [page(1, 'Cover'), page(2, ''), page(4, 'Annex A')];
    const text = transcribedText({ pages }, 4);
    expect(text.text).toBe(`Cover\n\n${missingPageLine(3)}\n\nAnnex A`);
    expect(text.pageSpans).toEqual([
      { page: 1, start: 0, end: 5 },
      { page: 4, start: text.text.length - 7, end: text.text.length },
    ]);
    for (const span of text.pageSpans) {
      expect(text.text.slice(span.start, span.end)).toBe(
        pages.find((entry) => entry.page === span.page)?.text,
      );
    }
  });

  it('keeps no span for a page the text cap cut', () => {
    const text = transcribedText(
      { pages: [page(1, 'a'.repeat(60)), page(2, 'b'.repeat(60))] },
      2,
      80,
    );
    expect(text.pageSpans).toEqual([{ page: 1, start: 0, end: 60 }]);
  });

  it('counts the places the transcriber marked as unreadable', () => {
    const text = transcribedText({ pages: [page(1, 'a [illegible] b', 1), page(2, 'c', 2)] }, 2);
    expect(text.illegibleMarks).toBe(3);
  });

  it('stops at the text cap and says so', () => {
    const text = transcribedText(
      { pages: [page(1, 'a'.repeat(60)), page(2, 'b'.repeat(60))] },
      2,
      80,
    );
    expect(text.text).toHaveLength(80);
    expect(text.truncated).toBe(true);
  });
});

describe('pageRanges', () => {
  it('folds runs of pages', () => {
    expect(pageRanges([7])).toBe('7');
    expect(pageRanges([2, 3, 4, 9, 11, 12])).toBe('2-4, 9, 11-12');
    expect(pageRanges([])).toBe('');
  });
});
