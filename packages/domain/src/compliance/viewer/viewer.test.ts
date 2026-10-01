import { describe, expect, it } from 'vitest';

import { Locator, locateAll, type SpanLine } from './locator.js';
import { EMPTY_SOURCE, needsPageIndex, sourcePayload } from './payload.js';
import { chooseSource, sourceInputs, type SourceDocument } from './source.js';

const TURNOVER =
  'The Bidder shall have an average annual turnover of USD 22,400,000 over the last three years.';

function span(spanId: string, text: string, order = 0): SpanLine {
  return {
    spanId,
    page: 1,
    order,
    text,
    x0: 72,
    top: 100 + order * 14,
    x1: 520,
    bottom: 112 + order * 14,
    pageWidth: 612,
    pageHeight: 792,
  };
}

const SPANS = [
  span('p1_l0', 'SECTION III - EVALUATION AND QUALIFICATION', 0),
  span('p1_l1', 'The Bidder shall have an average annual', 1),
  span('p1_l2', 'turnover of USD 22,400,000 over the last three years.', 2),
  span('p1_l3', 'Bids must be accompanied by a bid security.', 3),
];

describe('Locator', () => {
  const locator = Locator.overSpans(SPANS);

  it('returns both lines of a quote that straddles them — the ordinary case, not the edge', () => {
    expect(locator.locate(TURNOVER)).toEqual(['p1_l1', 'p1_l2']);
    expect(locator.find(TURNOVER)).toEqual([
      { key: 'p1_l1', start: 0, end: 39 },
      { key: 'p1_l2', start: 0, end: 53 },
    ]);
  });

  it('returns only the line a short quote sits in, with offsets inside it', () => {
    expect(locator.find('bid security')).toEqual([{ key: 'p1_l3', start: 30, end: 42 }]);
  });

  it('locates nothing that is not there — no fuzzy fallback', () => {
    expect(locator.locate('ISO 9001 certification is required.')).toEqual([]);
    expect(locator.locate('')).toEqual([]);
  });

  it('ignores case and typography', () => {
    expect(locator.locate('Section III \u{2013} Evaluation')).toEqual(['p1_l0']);
  });

  it('keeps offsets exact past lines that canonicalise to nothing', () => {
    const padded = Locator.overSpans([
      span('p1_l0', '   '),
      span('p1_l1', 'Bids must be accompanied by a bid security.', 1),
    ]);
    expect(padded.locate('bid security')).toEqual(['p1_l1']);
  });

  it('omits quotes it could not find rather than listing them empty', () => {
    const found = locateAll(
      [
        ['1', TURNOVER],
        ['2', 'A requirement nobody wrote down.'],
      ],
      SPANS,
    );
    expect(Object.keys(found)).toEqual(['1']);
    expect(Object.getPrototypeOf(locateAll([['__proto__', 'bid security']], SPANS))).toBe(
      Object.prototype,
    );
  });
});

const NOTICE = `<p>Invitation for bids.</p><p>${TURNOVER}</p>`;
const doc = (id: string, text: string, fields: Partial<SourceDocument> = {}): SourceDocument => ({
  id,
  kind: 'tor',
  url: `https://example.org/${id}`,
  isPdf: false,
  text,
  ...fields,
});
const filler = 'Filler. '.repeat(30);

describe('chooseSource', () => {
  it('opens the notice body when that is where the criteria are', () => {
    expect(chooseSource(sourceInputs(NOTICE, []), [TURNOVER])?.input.kind).toBe('notice_body');
  });

  it('gives a tie to the document, and to a PDF over any other document', () => {
    const tor = doc('tor', `Terms of Reference. ${TURNOVER} ${filler}`);
    expect(chooseSource(sourceInputs(NOTICE, [tor]), [TURNOVER])?.input.documentId).toBe('tor');
    const pdf = doc('pdf', `Bidding document. ${TURNOVER}`, { kind: 'bidding', isPdf: true });
    expect(chooseSource(sourceInputs(NOTICE, [tor, pdf]), [TURNOVER])?.input.documentId).toBe(
      'pdf',
    );
  });

  it('still opens the notice when it evidences strictly more', () => {
    const unrelated = doc('tor', 'Something else entirely. '.repeat(20));
    expect(chooseSource(sourceInputs(NOTICE, [unrelated]), [TURNOVER])?.input.kind).toBe(
      'notice_body',
    );
  });

  it('opens the document when it is what evidences the criteria', () => {
    const inputs = sourceInputs('<p>Invitation for bids.</p>', [
      doc('other', 'Something else entirely. '.repeat(20)),
      doc('bidding', `Terms of Reference. ${TURNOVER} Further conditions apply. ${filler}`, {
        kind: 'bidding',
      }),
    ]);
    expect(chooseSource(inputs, [TURNOVER])?.input.documentId).toBe('bidding');
  });

  it('has no source when nothing is readable, and opens the tender when nothing was extracted', () => {
    expect(chooseSource(sourceInputs('', []), [])).toBeNull();
    expect(chooseSource(sourceInputs(NOTICE, []), [])).not.toBeNull();
  });
});

describe('sourcePayload', () => {
  const row = (quote: string) => ({ id: 'row-1', evidenceQuote: quote });
  const payloadFor = (notice: string, quote: string) =>
    sourcePayload(chooseSource(sourceInputs(notice, []), [quote]), [row(quote)], null);

  it('gives a text source the character range of each quote', () => {
    const payload = payloadFor(NOTICE, TURNOVER);
    const [hit] = payload.ranges['row-1'] ?? [];
    const [block = 0, start = 0, end = 0] = hit ?? [];
    expect(payload.blocks[block]?.text.slice(start, end)).toContain('22,400,000');
    expect(payload.highlights).toEqual({});
  });

  it('keeps the paragraphs the notice had', () => {
    const payload = sourcePayload(chooseSource(sourceInputs(NOTICE, []), []), [], null);
    expect(payload.blocks.map((block) => block.text)).toEqual(['Invitation for bids.', TURNOVER]);
  });

  it('marks a quote spanning two paragraphs in both', () => {
    const notice =
      '<p>3) Financial Capacity.</p><p>Minimum average annual turnover of USD 200,000.</p>';
    const payload = payloadFor(
      notice,
      '3) Financial Capacity. Minimum average annual turnover of USD 200,000.',
    );
    expect(payload.ranges['row-1']?.map((hit) => hit[0])).toEqual([0, 1]);
  });

  it('does not shift offsets after a paragraph that ends in a space', () => {
    const notice = '<p>Uzbekistan Digital Inclusion Project </p><p>Credit No: 7425-UZ.</p>';
    const payload = payloadFor(notice, 'Credit No: 7425-UZ.');
    const [block = 0, start = 0, end = 0] = payload.ranges['row-1']?.[0] ?? [];
    expect(payload.blocks[block]?.text.slice(start, end)).toBe('Credit No: 7425-UZ.');
  });

  it('gives no range to a quote the source does not contain', () => {
    expect(payloadFor(NOTICE, 'A sentence from a different tender.').ranges).toEqual({});
  });

  it('says why a document has no page geometry rather than inventing one', () => {
    const source = chooseSource(
      sourceInputs('', [doc('tor', `Terms of Reference. ${TURNOVER} ${filler}`)]),
      [TURNOVER],
    );
    const payload = sourcePayload(source, [row(TURNOVER)], null);
    expect([payload.problem, payload.spans, needsPageIndex(source)]).toEqual([
      'not_a_pdf',
      [],
      false,
    ]);
    expect(Object.keys(payload.ranges)).toEqual(['row-1']);
  });

  it('draws boxes on an indexed PDF, and falls back to its text when nothing locates', () => {
    const pdf = doc('pdf', `Section III. ${TURNOVER}`, { isPdf: true });
    const source = chooseSource(sourceInputs('', [pdf]), [TURNOVER]);
    expect(needsPageIndex(source)).toBe(true);
    const boxed = sourcePayload(source, [row(TURNOVER)], { spans: SPANS });
    expect([boxed.highlights, boxed.blocks, boxed.ranges]).toEqual([
      { 'row-1': ['p1_l1', 'p1_l2'] },
      [],
      {},
    ]);
    const unlocated = sourcePayload(source, [row(TURNOVER)], {
      spans: [span('p1_l0', 'Unrelated line')],
    });
    expect([unlocated.spans, Object.keys(unlocated.ranges)]).toEqual([[], ['row-1']]);
  });

  it('passes an index problem through and returns an empty payload for no source', () => {
    const source = chooseSource(sourceInputs('', [doc('pdf', TURNOVER, { isPdf: true })]), [
      TURNOVER,
    ]);
    expect(sourcePayload(source, [row(TURNOVER)], { problem: 'file_missing' }).problem).toBe(
      'file_missing',
    );
    expect(sourcePayload(source, [row(TURNOVER)], { spans: [] }).problem).toBe('no_text_layer');
    expect(sourcePayload(null, [], null)).toEqual(EMPTY_SOURCE);
  });
});
