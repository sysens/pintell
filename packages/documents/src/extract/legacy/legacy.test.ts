import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';
import { utils, write } from 'xlsx';

import { sniffFormat } from '../../fetch/sniff.js';
import { extractDocument } from '../extract.js';
import type { ExtractionOutcome } from '../types.js';
import { extractLegacyOfficeIsolated } from './isolated.js';

/** ADB's proposal-form authorization letter (a CSRN template), author metadata scrubbed. */
const LETTER = new Uint8Array(
  readFileSync(new URL('../__fixtures__/authorization-letter.doc', import.meta.url)),
);

/** A workbook in both `.xls` encodings Excel writes: binary (BIFF8) and XML Spreadsheet 2003. */
function workbook(bookType: 'biff8' | 'xlml'): Uint8Array {
  const book = utils.book_new();
  utils.book_append_sheet(
    book,
    utils.aoa_to_sheet([
      ['EVALUATION CRITERIA', '', 'Max.'],
      ['I. Qualifications and Experience of the Consultant', '', 450],
      ['II. Approach and Methodology', '', 150],
    ]),
    'Summary Sheet',
  );
  // SheetJS types the written file loosely; the guard checks what came back.
  const bytes = [write(book, { bookType, type: 'buffer' })].find((value) => Buffer.isBuffer(value));
  if (bytes === undefined) {
    throw new Error('SheetJS wrote no buffer');
  }
  return new Uint8Array(bytes);
}

const textOf = (outcome: ExtractionOutcome): string =>
  outcome.kind === 'ok' ? outcome.extraction.text : `(${outcome.kind})`;

describe('legacy Office formats', () => {
  it('tells a Word binary from both kinds of Excel .xls by their bytes', () => {
    expect(sniffFormat(LETTER, 'application/msword')).toBe('doc');
    expect(sniffFormat(workbook('biff8'), null)).toBe('xls');
    expect(sniffFormat(workbook('xlml'), 'application/vnd.ms-excel')).toBe('xls');
    // An OLE header whose directory points past the end of the file.
    expect(sniffFormat(LETTER.subarray(0, 600), null)).toBeNull();
  });

  it('reads the text of a .doc as written', async () => {
    const outcome = await extractDocument(LETTER);
    expect(outcome).toMatchObject({
      kind: 'ok',
      extraction: { format: 'doc', hasTextLayer: true },
    });
    expect(textOf(outcome)).toContain('This is to authorize [name and title of representative]');
  });

  it('reads each .xls sheet as rows, from either encoding', async () => {
    for (const bytes of [workbook('biff8'), workbook('xlml')]) {
      const text = textOf(await extractDocument(bytes));
      expect(text).toContain('Sheet: Summary Sheet');
      expect(text).toContain('II. Approach and Methodology |  | 150');
    }
  });

  it('stops at the text cap', async () => {
    const outcome = await extractDocument(workbook('biff8'), { maxChars: 40 });
    expect(outcome).toMatchObject({ kind: 'ok', extraction: { truncated: true } });
    expect(textOf(outcome)).toHaveLength(40);
  });

  it('reports a parser that never answers as a malformed file of its own format', async () => {
    const script = new URL(
      `data:text/javascript,${encodeURIComponent('setInterval(() => undefined, 1000);')}`,
    );
    const outcome = await extractLegacyOfficeIsolated(LETTER, 'doc', 100, {
      script,
      timeoutMs: 300,
    });
    expect(outcome).toMatchObject({ kind: 'failed', format: 'doc', reason: 'malformed' });
    expect(outcome.kind === 'failed' ? outcome.detail : '').toContain('the DOC parser');
  });
});
