import { describe, expect, it } from 'vitest';

import type { PdfSpan } from '../extract/types.js';
import { chunkPdfSpans } from './pdf-chunker.js';

function span(page: number, line: number, text: string, top: number): PdfSpan {
  return {
    spanId: `p${page}_l${line}`,
    page,
    ordinal: 0,
    text,
    x0: 72,
    top,
    x1: 72 + text.length * 5,
    bottom: top + 12,
    pageWidth: 612,
    pageHeight: 792,
  };
}

const PAGE_ONE = [
  span(1, 0, '3.2 Financial Capacity', 60),
  span(1, 1, 'The average annual turnover shall be at least USD 22.4 million', 84),
  span(1, 2, 'over the last three years, as shown by audited financial statements.', 98),
  span(1, 3, 'Experience of at least three similar contracts is required.', 122),
];
const PAGE_TWO = [span(2, 0, 'Annex A: Forms of Bid Security to be submitted with the bid.', 40)];
const TEXT = `${PAGE_ONE.map((line) => line.text).join('\n')}\n1\n\n${PAGE_TWO.map((line) => line.text).join('\n')}`;

describe('chunkPdfSpans', () => {
  it('never lets a chunk straddle a page', () => {
    const chunks = chunkPdfSpans([...PAGE_ONE, ...PAGE_TWO], {
      chunkChars: 900,
      minChunkChars: 10,
    });
    expect(chunks.map((chunk) => chunk.page)).toEqual([1, 2]);
    expect(chunks[0]?.spanIds).toEqual(['p1_l0', 'p1_l1', 'p1_l2', 'p1_l3']);
  });

  it('draws the union rectangle of its lines with the page size', () => {
    const [first] = chunkPdfSpans(PAGE_ONE, { minChunkChars: 10 });
    expect(first?.box).toEqual({
      x0: 72,
      top: 60,
      x1: 72 + 68 * 5,
      bottom: 134,
      pageWidth: 612,
      pageHeight: 792,
    });
  });

  it('packs whole lines up to the target', () => {
    const chunks = chunkPdfSpans(PAGE_ONE, { chunkChars: 100, minChunkChars: 10 });
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.flatMap((chunk) => chunk.spanIds ?? [])).toEqual([
      'p1_l0',
      'p1_l1',
      'p1_l2',
      'p1_l3',
    ]);
  });

  it('locates chunks in the extracted text when it is given', () => {
    const chunks = chunkPdfSpans([...PAGE_ONE, ...PAGE_TWO], { text: TEXT, minChunkChars: 10 });
    for (const chunk of chunks) {
      expect(chunk.charStart).not.toBeNull();
      expect(TEXT.slice(chunk.charStart ?? -1, chunk.charEnd ?? -1)).toBe(chunk.text);
    }
    expect(chunks[0]?.embedText).toBe(PAGE_ONE.map((line) => line.text).join(' '));
  });

  it('leaves offsets null for lines past the text cap', () => {
    const chunks = chunkPdfSpans([...PAGE_ONE, ...PAGE_TWO], {
      text: TEXT.slice(0, 120),
      minChunkChars: 10,
    });
    expect(chunks[1]).toMatchObject({ page: 2, charStart: null, charEnd: null });
    expect(chunks[1]?.text).toBe(PAGE_TWO[0]?.text);
  });

  it('keeps a short last line with its page and drops a page that is only a page number', () => {
    const chunks = chunkPdfSpans(
      [...PAGE_ONE, span(1, 5, 'End.', 700), span(3, 0, 'Page 3', 780)],
      {
        chunkChars: 200,
        minChunkChars: 20,
      },
    );
    expect(chunks.every((chunk) => chunk.page === 1)).toBe(true);
    expect(chunks.at(-1)?.spanIds?.at(-1)).toBe('p1_l5');
  });

  it('returns nothing for a document without spans', () => {
    expect(chunkPdfSpans([])).toEqual([]);
  });
});
