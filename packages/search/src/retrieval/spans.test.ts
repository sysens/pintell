import { describe, expect, it } from 'vitest';

import { coveringSpans, pdfLocationOf, type SpanLine, spansByPage } from './spans.js';

const DOCUMENT = '6f1c1f1e-6b3a-5a2c-9a70-2f0e51f4a1d2';

function line(index: number, text: string, page = 3): SpanLine {
  return {
    documentId: DOCUMENT,
    page,
    spanId: `p${String(page)}_l${String(index)}`,
    ordinal: index,
    text,
    x0: 72,
    top: 100 + index * 14,
    x1: 520,
    bottom: 112 + index * 14,
    pageWidth: 595.28,
    pageHeight: 841.89,
  };
}

const PAGE = [
  line(0, 'Section 3. Qualification Criteria'),
  line(1, '3.1 The Bidder shall have'),
  line(2, 'an average annual turnover'),
  line(3, 'of USD 2 million.'),
  line(4, 'Section 4. Forms'),
];

const ids = (run: readonly SpanLine[]): string[] => run.map((span) => span.spanId);

describe('coveringSpans', () => {
  it('finds the consecutive lines that tile the chunk exactly', () => {
    const chunk = '3.1 The Bidder shall have\nan average annual turnover\nof USD 2 million.';
    expect(ids(coveringSpans(chunk, PAGE))).toEqual(['p3_l1', 'p3_l2', 'p3_l3']);
  });

  it('steps over lines too short to have a span, which the page text still holds', () => {
    const chunk = '3.1 The Bidder shall have\n•\nan average annual turnover\n7\nof USD 2 million.';
    expect(ids(coveringSpans(chunk, PAGE))).toEqual(['p3_l1', 'p3_l2', 'p3_l3']);
  });

  it('accepts a chunk that is one whole line', () => {
    expect(ids(coveringSpans('Section 4. Forms', PAGE))).toEqual(['p3_l4']);
  });

  it('draws nothing when the chunk holds text no span accounts for', () => {
    const chunk = '3.1 The Bidder shall have\nan unindexed sentence\nof USD 2 million.';
    expect(coveringSpans(chunk, PAGE)).toEqual([]);
  });

  it('draws nothing when the chunk ends inside a line', () => {
    expect(coveringSpans('3.1 The Bidder shall have\nan average', PAGE)).toEqual([]);
  });

  it('draws nothing for a chunk from another page', () => {
    expect(coveringSpans('Annex B. Bank Guarantee', PAGE)).toEqual([]);
  });

  it('tries the next start when a shorter line is a prefix of the real first line', () => {
    const page = [
      line(0, '3.1'),
      line(1, '3.1 The Bidder shall have'),
      line(2, 'an average annual turnover'),
    ];
    const chunk = '3.1 The Bidder shall have\nan average annual turnover';
    expect(ids(coveringSpans(chunk, page))).toEqual(['p3_l1', 'p3_l2']);
  });

  it('ignores surrounding whitespace and handles empty input', () => {
    expect(ids(coveringSpans('\n of USD 2 million. \n', PAGE))).toEqual(['p3_l3']);
    expect(coveringSpans('   ', PAGE)).toEqual([]);
    expect(coveringSpans('of USD 2 million.', [])).toEqual([]);
  });
});

describe('pdfLocationOf', () => {
  it('gives one box per covered line with the page size', () => {
    const location = pdfLocationOf(
      3,
      [PAGE[1], PAGE[2]].filter((span) => span !== undefined),
    );
    expect(location).toEqual({
      page: 3,
      pageWidth: 595.28,
      pageHeight: 841.89,
      spanIds: ['p3_l1', 'p3_l2'],
      boxes: [
        { x0: 72, top: 114, x1: 520, bottom: 126 },
        { x0: 72, top: 128, x1: 520, bottom: 140 },
      ],
    });
  });

  it('is null without lines, so the citation falls back to text offsets', () => {
    expect(pdfLocationOf(3, [])).toBeNull();
  });
});

describe('spansByPage', () => {
  it('groups rows by document and page, keeping reading order', () => {
    const grouped = spansByPage([line(0, 'a line', 1), line(1, 'b line', 1), line(0, 'c line', 2)]);
    expect([...grouped.keys()]).toEqual([`${DOCUMENT}|1`, `${DOCUMENT}|2`]);
    expect(grouped.get(`${DOCUMENT}|1`)?.map((span) => span.text)).toEqual(['a line', 'b line']);
  });
});
