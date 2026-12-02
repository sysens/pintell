import { PDFDocument, StandardFonts } from 'pdf-lib';
import { describe, expect, it } from 'vitest';

import { extractPdf } from './pdf.js';
import { splitPdfIsolated } from './split-isolated.js';
import { splitPdf } from './split.js';

/** A PDF whose page `n` reads "Sheet n of the tender". */
async function numberedPdf(pages: number): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  for (let page = 1; page <= pages; page += 1) {
    document
      .addPage([300, 200])
      .drawText(`Sheet ${String(page)} of the tender`, { x: 20, y: 100, size: 14, font });
  }
  return document.save();
}

async function pageTexts(bytes: Uint8Array): Promise<readonly string[]> {
  const outcome = await extractPdf(bytes, 10_000);
  if (outcome.kind !== 'ok' || outcome.extraction.format !== 'pdf') {
    throw new Error(`expected a readable PDF, got ${outcome.kind}`);
  }
  return outcome.extraction.pages;
}

/** A stand-in thread entry: the protocol is what is under test, not pdf-lib. */
function thread(body: string): URL {
  const source = `import { parentPort } from 'node:worker_threads';\n${body}`;
  return new URL(`data:text/javascript,${encodeURIComponent(source)}`);
}

describe('splitPdf', () => {
  it('cuts a document into parts that hold exactly their pages, in order', async () => {
    const outcome = await splitPdf(await numberedPdf(7), { pagesPerPart: 3 });
    if (outcome.kind !== 'ok') {
      throw new Error(outcome.detail);
    }
    expect(outcome.pageCount).toBe(7);
    expect(outcome.parts.map((part) => [part.firstPage, part.pageCount])).toEqual([
      [1, 3],
      [4, 3],
      [7, 1],
    ]);
    expect(await pageTexts(outcome.parts[1]?.bytes ?? new Uint8Array())).toEqual([
      'Sheet 4 of the tender',
      'Sheet 5 of the tender',
      'Sheet 6 of the tender',
    ]);
    expect(await pageTexts(outcome.parts[2]?.bytes ?? new Uint8Array())).toEqual([
      'Sheet 7 of the tender',
    ]);
  });

  it('cuts only the first pages when told where to stop, and counts the whole document', async () => {
    const outcome = await splitPdf(await numberedPdf(7), { pagesPerPart: 2, firstPages: 5 });
    if (outcome.kind !== 'ok') {
      throw new Error(outcome.detail);
    }
    expect(outcome.pageCount).toBe(7);
    expect(outcome.parts.map((part) => [part.firstPage, part.pageCount])).toEqual([
      [1, 2],
      [3, 2],
      [5, 1],
    ]);
    // A stop past the end is the whole document.
    const all = await splitPdf(await numberedPdf(3), { pagesPerPart: 2, firstPages: 40 });
    expect(all.kind === 'ok' && all.parts.map((part) => part.pageCount)).toEqual([2, 1]);
  });

  it('returns a document that fits one part as it is', async () => {
    const bytes = await numberedPdf(3);
    const outcome = await splitPdf(bytes, { pagesPerPart: 10 });
    expect(outcome).toEqual({
      kind: 'ok',
      pageCount: 3,
      parts: [{ firstPage: 1, pageCount: 3, bytes }],
    });
  });

  it('cuts out chosen pages alone, each a part of its own, in document order', async () => {
    const outcome = await splitPdf(await numberedPdf(7), { pages: [6, 2, 2, 9, 0] });
    if (outcome.kind !== 'ok') {
      throw new Error(outcome.detail);
    }
    // Pages the document does not have are left out; a page asked for twice comes once.
    expect(outcome.parts.map((part) => [part.firstPage, part.pageCount])).toEqual([
      [2, 1],
      [6, 1],
    ]);
    expect(await pageTexts(outcome.parts[1]?.bytes ?? new Uint8Array())).toEqual([
      'Sheet 6 of the tender',
    ]);
  });

  it('reports bytes that are not a PDF instead of throwing', async () => {
    const outcome = await splitPdf(new TextEncoder().encode('not a pdf at all'), {
      pagesPerPart: 2,
    });
    expect(outcome.kind).toBe('failed');
  });
});

describe('splitPdfIsolated', () => {
  it('turns a crashed splitter into a failed outcome', async () => {
    const script = thread(`
      parentPort.once('message', () => {
        void Promise.reject(new Error('object stream is damaged'));
      });`);
    const outcome = await splitPdfIsolated(
      new Uint8Array([37, 80, 68, 70]),
      { pagesPerPart: 2 },
      { script },
    );
    expect(outcome).toEqual({
      kind: 'failed',
      detail: expect.stringContaining('object stream is damaged') as string,
    });
  });
});
