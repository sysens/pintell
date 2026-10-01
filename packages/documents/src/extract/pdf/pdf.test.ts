import { readFileSync } from 'node:fs';

import { beforeAll, describe, expect, it } from 'vitest';

import type { PdfExtraction } from '../types.js';
import { extractPdf } from './pdf.js';

/**
 * A three-page PDF written by hand (Helvetica, one line per text object, a
 * correct xref table): page 1 is a 612×792 qualification section with a
 * two-column table row and a page number, page 2 a 300×400 annex, page 3 the
 * same size rotated 90°.
 */
const FIXTURE = readFileSync(new URL('../__fixtures__/qualification.pdf', import.meta.url));

async function extractFixture(maxChars = 400_000): Promise<PdfExtraction> {
  const outcome = await extractPdf(FIXTURE, maxChars);
  if (outcome.kind !== 'ok' || outcome.extraction.format !== 'pdf') {
    throw new Error(`fixture did not extract: ${JSON.stringify(outcome)}`);
  }
  return outcome.extraction;
}

describe('extractPdf', () => {
  // pdf.js and its in-thread worker take seconds to load on a cold runner; the
  // fixture is parsed once and the read-only assertions share the result.
  let parsed: PdfExtraction;
  beforeAll(async () => {
    parsed = await extractFixture();
  }, 120_000);

  it('reads every page, in order, one line per text line', () => {
    const pdf = parsed;

    expect(pdf.pageCount).toBe(3);
    expect(pdf.pages).toHaveLength(3);
    expect(pdf.pages[0]?.split('\n')).toEqual([
      '3.2 Financial Capacity',
      'The average annual turnover shall be at least USD 22.4 million',
      'over the last three years, as shown by audited financial statements.',
      'Criterion Requirement',
      'Turnover USD 22.4m',
      'Experience of at least three similar contracts is required.',
      '1',
    ]);
    expect(pdf.pages[1]).toBe('Annex A: Forms of Bid Security');
    expect(pdf.text).toContain('USD 22.4 million\nover the last three years');
    expect(pdf.text).toContain('statements.\nCriterion');
    expect(pdf.hasTextLayer).toBe(true);
    expect(pdf.truncated).toBe(false);
    expect(pdf.failedPages).toEqual([]);
  });

  it('indexes lines as spans with top-left coordinates in points', () => {
    const pdf = parsed;
    const heading = pdf.spans[0];

    expect(heading).toMatchObject({
      spanId: 'p1_l0',
      page: 1,
      ordinal: 0,
      text: '3.2 Financial Capacity',
      pageWidth: 612,
      pageHeight: 792,
    });
    // Baseline at y=720 from the bottom is 72 pt from the top; the 14 pt box
    // sits mostly above it (Helvetica descent ≈ 0.2 em below).
    expect(heading?.x0).toBeCloseTo(72, 0);
    expect(heading?.bottom).toBeGreaterThan(72);
    expect(heading?.bottom).toBeLessThan(76);
    expect(heading?.top).toBeGreaterThan(58);
    expect(heading?.top).toBeLessThan(62);
    expect(heading?.x1).toBeGreaterThan(200);
  });

  it('keeps two cells on one baseline as one line spanning both', () => {
    const pdf = parsed;
    const row = pdf.spans.find((span) => span.text === 'Criterion Requirement');

    expect(row?.x0).toBeCloseTo(72, 0);
    expect(row?.x1).toBeGreaterThan(300);
  });

  it('skips single-character lines but keeps their slot in the ids', () => {
    const pdf = parsed;
    const pageOne = pdf.spans.filter((span) => span.page === 1);

    expect(pageOne.map((span) => span.spanId)).toEqual([
      'p1_l0',
      'p1_l1',
      'p1_l2',
      'p1_l3',
      'p1_l4',
      'p1_l5',
    ]);
    expect(pdf.text).toContain('\n1\n\nAnnex A');
  });

  it('numbers ordinals across pages and carries each page size', () => {
    const pdf = parsed;

    expect(pdf.spans.map((span) => span.ordinal)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(pdf.spans[6]).toMatchObject({
      spanId: 'p2_l0',
      page: 2,
      pageWidth: 300,
      pageHeight: 400,
    });
  });

  it('maps a rotated page onto the rotated canvas', () => {
    const pdf = parsed;
    const rotated = pdf.spans.find((span) => span.page === 3);

    expect(rotated).toMatchObject({ text: 'Rotated annex page', pageWidth: 400, pageHeight: 300 });
    for (const value of [rotated?.x0, rotated?.x1]) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(400);
    }
    // Rotated 90°, the line runs down the canvas: taller than it is wide.
    const height = (rotated?.bottom ?? 0) - (rotated?.top ?? 0);
    const width = (rotated?.x1 ?? 0) - (rotated?.x0 ?? 0);
    expect(height).toBeGreaterThan(width);
  });

  it('stops at the text cap and says so', async () => {
    const pdf = await extractFixture(40);

    expect(pdf.text.length).toBeLessThanOrEqual(40);
    expect(pdf.truncated).toBe(true);
    // Span indexing is bounded by its own limits, not by the text cap.
    expect(pdf.spans.length).toBe(8);
  });

  it('does not detach the caller’s buffer', async () => {
    const bytes = new Uint8Array(FIXTURE);
    await extractPdf(bytes, 1000);
    expect(bytes.byteLength).toBe(FIXTURE.byteLength);
  });

  it('reports a file pdf.js cannot open as malformed', async () => {
    const outcome = await extractPdf(Buffer.from('%PDF-1.4\nthis is not a pdf body at all'), 1000);
    expect(outcome).toMatchObject({ kind: 'failed', format: 'pdf', reason: 'malformed' });
  });
});
