import { describe, expect, it } from 'vitest';

import { CSV_BOM, detectDelimiter, formatCsv, formatCsvRow, parseCsv } from './csv';

describe('parseCsv', () => {
  it('reads quoted fields holding separators, escaped quotes and line breaks', () => {
    const text = 'a,b,c\r\n"x, y","say ""hi""","line one\nline two"\r\nplain,,end\r\n';
    const parsed = parseCsv(text, ',');
    expect(parsed).toEqual({
      ok: true,
      records: [
        { line: 1, cells: ['a', 'b', 'c'] },
        { line: 2, cells: ['x, y', 'say "hi"', 'line one\nline two'] },
        { line: 4, cells: ['plain', '', 'end'] },
      ],
    });
  });

  it('strips the byte-order mark and reads a file without a final line break', () => {
    const parsed = parseCsv(`${CSV_BOM}notice_id;category\nOP1;supply`, ';');
    expect(parsed).toEqual({
      ok: true,
      records: [
        { line: 1, cells: ['notice_id', 'category'] },
        { line: 2, cells: ['OP1', 'supply'] },
      ],
    });
  });

  it('reports the line of a quote that is never closed', () => {
    expect(parseCsv('a,b\n1,"open\n2,3\n', ',')).toEqual({
      ok: false,
      reason: 'unterminated_quote',
      line: 2,
    });
  });
});

describe('detectDelimiter', () => {
  it('picks the separator the header uses most, ignoring the byte-order mark', () => {
    expect(detectDelimiter(`${CSV_BOM}notice_id;category;subcategory\n1,2`)).toBe(';');
    expect(detectDelimiter('notice_id\tcategory\n')).toBe('\t');
    expect(detectDelimiter('notice_id,category\n')).toBe(',');
    expect(detectDelimiter('notice_id\n')).toBe(',');
  });
});

describe('formatCsvRow', () => {
  it('quotes cells holding the separator, quotes, line breaks or edge spaces', () => {
    expect(formatCsvRow(['plain', 'a,b', 'say "hi"', 'two\nlines', ' padded'], ',')).toBe(
      'plain,"a,b","say ""hi""","two\nlines"," padded"',
    );
  });

  it('quotes by the separator in use', () => {
    expect(formatCsvRow(['a,b', 'c;d'], ';')).toBe('a,b;"c;d"');
  });

  it('writes numbers as numbers and null as an empty cell', () => {
    expect(formatCsvRow([0.45, null, 3, Number.NaN], ',')).toBe('0.45,,3,');
  });

  it('neuters cells a spreadsheet would run as a formula', () => {
    expect(formatCsvRow(['=HYPERLINK("x")', '+1', '-2', '@SUM(A1)'], ',')).toBe(
      `"'=HYPERLINK(""x"")",'+1,'-2,'@SUM(A1)`,
    );
  });
});

describe('formatCsv', () => {
  it('writes a byte-order mark and CRLF line breaks, and reads back what it wrote', () => {
    const rows = [
      ['notice_id', 'title'],
      ['OP1', 'Roads, bridges and "tunnels"'],
    ];
    const text = formatCsv(rows, ';');
    expect(text).toBe(`${CSV_BOM}notice_id;title\r\nOP1;"Roads, bridges and ""tunnels"""\r\n`);
    const parsed = parseCsv(text, detectDelimiter(text));
    expect(parsed.ok && parsed.records.map((record) => record.cells)).toEqual(rows);
  });
});
