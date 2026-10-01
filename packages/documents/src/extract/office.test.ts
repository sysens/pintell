import { beforeAll, describe, expect, it } from 'vitest';

import {
  buildDocx,
  buildXlsx,
  buildZip,
  wordParagraph,
  wordTable,
} from '../__fixtures__/office.js';
import { docxToHtml, extractDocx, preflightOfficeZip } from './docx.js';
import { extractXlsx } from './xlsx.js';

describe('extractDocx', () => {
  // mammoth and JSZip load slowly on a cold runner; load them once up front.
  beforeAll(async () => {
    await docxToHtml(buildDocx(wordParagraph('warm-up')));
  }, 60_000);

  it('reads paragraphs', async () => {
    const outcome = await extractDocx(
      buildDocx(wordParagraph('Minimum average annual turnover of US$10,000,000')),
      1000,
    );
    expect(outcome).toMatchObject({
      kind: 'ok',
      extraction: { format: 'docx', hasTextLayer: true, pageCount: null },
    });
    expect(outcome.kind === 'ok' ? outcome.extraction.text : '').toContain('US$10,000,000');
  });

  it('reads table cells, row by row, in document order', async () => {
    // Qualification criteria live in tables far more often than in prose.
    const body =
      wordParagraph('3. Qualification', 'Heading1') +
      wordTable([
        ['Criterion', 'Single Entity', 'Each Party'],
        ['Similar contracts', '2', '1'],
      ]) +
      wordParagraph('4. Submission');
    const outcome = await extractDocx(buildDocx(body), 1000);
    expect(outcome.kind === 'ok' ? outcome.extraction.text : '').toBe(
      '3. Qualification\nCriterion | Single Entity | Each Party\nSimilar contracts | 2 | 1\n4. Submission',
    );
  });

  it('keeps Word headings and the Title style as headings in the HTML', async () => {
    const html = await docxToHtml(
      buildDocx(wordParagraph('Terms of Reference', 'Title') + wordParagraph('Scope', 'Heading2')),
    );
    expect(html).toContain('<h1>Terms of Reference</h1>');
    expect(html).toContain('<h2>Scope</h2>');
  });

  it('reports a zip that is not a Word document as malformed', async () => {
    const outcome = await extractDocx(buildZip([{ name: 'word/other.xml', data: '<x/>' }]), 1000);
    expect(outcome).toMatchObject({ kind: 'failed', format: 'docx', reason: 'malformed' });
  });

  it('refuses an archive that declares an absurd uncompressed size', () => {
    const archive = buildZip([{ name: 'word/document.xml', data: '<x/>', store: true }]);
    // Patch the central directory's uncompressed size to 4 GiB − 1.
    const directory = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    archive.writeUInt32LE(0xffffffff, directory + 24);
    expect(preflightOfficeZip(archive)).toMatchObject({ ok: false, reason: 'too_large' });
  });
});

describe('extractXlsx', () => {
  it('reads shared strings, numbers and booleans row by row under the sheet name', () => {
    const workbook = buildXlsx([
      {
        name: 'Qualification',
        rows: [
          ['Criterion', 'Requirement'],
          ['Average annual turnover (USD)', 22_400_000],
          ['Joint venture allowed', true],
        ],
      },
      { name: 'Staff', rows: [['Team Leader', 10]] },
    ]);
    const outcome = extractXlsx(workbook, 10_000);

    expect(outcome.kind === 'ok' ? outcome.extraction.text : '').toBe(
      'Sheet: Qualification\nCriterion | Requirement\nAverage annual turnover (USD) | 22400000\n' +
        'Joint venture allowed | TRUE\n\nSheet: Staff\nTeam Leader | 10',
    );
  });

  it('keeps gaps between filled cells and skips empty rows', () => {
    const workbook = buildXlsx([
      {
        name: 'S',
        rows: [
          ['Turnover', null, 'USD 5m'],
          [null, null],
        ],
      },
    ]);
    const outcome = extractXlsx(workbook, 10_000);
    expect(outcome.kind === 'ok' ? outcome.extraction.text : '').toBe(
      'Sheet: S\nTurnover |  | USD 5m',
    );
  });

  it('reads inline strings and ignores phonetic guides', () => {
    const sheet =
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1">' +
      '<c r="A1" t="inlineStr"><is><t>Inline</t></is></c>' +
      '<c r="B1" t="s"><v>0</v></c></row></sheetData></worksheet>';
    const workbook = buildZip([
      {
        name: 'xl/workbook.xml',
        data: '<workbook><sheets><sheet name="One" sheetId="1"/></sheets></workbook>',
      },
      {
        name: 'xl/sharedStrings.xml',
        data: '<sst><si><t>漢字</t><rPh><t>かんじ</t></rPh></si></sst>',
      },
      { name: 'xl/worksheets/sheet1.xml', data: sheet },
    ]);
    const outcome = extractXlsx(workbook, 10_000);
    expect(outcome.kind === 'ok' ? outcome.extraction.text : '').toBe('Sheet: One\nInline | 漢字');
  });

  it('stops at the text cap', () => {
    const rows = Array.from({ length: 200 }, (_, index) => [`Row ${index}`, 'x'.repeat(50)]);
    const outcome = extractXlsx(buildXlsx([{ name: 'Big', rows }]), 500);
    expect(outcome).toMatchObject({ kind: 'ok', extraction: { truncated: true } });
    expect(outcome.kind === 'ok' ? outcome.extraction.text.length : 0).toBeLessThanOrEqual(500);
  });

  it('reports a workbook without its workbook part as malformed', () => {
    const outcome = extractXlsx(buildZip([{ name: 'xl/sharedStrings.xml', data: '<sst/>' }]), 1000);
    expect(outcome).toMatchObject({ kind: 'failed', format: 'xlsx', reason: 'malformed' });
  });
});
