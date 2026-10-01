import { describe, expect, it } from 'vitest';

import {
  categoryReviewHeader,
  formatCategoryReviewRow,
  parseCategoryCorrections,
  planCategoryCorrection,
  type CategoryReviewExportRow,
} from './category-review.js';
import { detectDelimiter, formatCsvRow, parseCsv } from './csv.js';

const csv = (...rows: string[]): string =>
  ['notice_id,category,subcategory', ...rows].join('\n') + '\n';

describe('parseCategoryCorrections', () => {
  it('reads valid rows, normalising case and padding', () => {
    const result = parseCategoryCorrections(csv('OP1, Supply ,', 'OP2,consulting,AUDIT'));
    expect(result).toEqual({
      ok: true,
      corrections: [
        { line: 2, noticeId: 'OP1', category: 'supply', subcategory: null },
        { line: 3, noticeId: 'OP2', category: 'consulting', subcategory: 'audit' },
      ],
    });
  });

  it('rejects the whole file for one bad value rather than half-applying it', () => {
    const result = parseCategoryCorrections(csv('OP1,supply,', 'OP2,spaceflight,'));
    expect(result).toEqual({
      ok: false,
      issues: [{ code: 'invalid_category', line: 3, value: 'spaceflight' }],
    });
  });

  it('reports every problem at once', () => {
    const result = parseCategoryCorrections(
      csv('OP1,nope,', 'OP1,supply,', 'OP3,consulting,cooking', 'bad id!,it,'),
    );
    expect(result.ok).toBe(false);
    expect(result.ok ? [] : result.issues.map((issue) => issue.code)).toEqual([
      'invalid_category',
      'duplicate_notice_id',
      'invalid_subcategory',
      'invalid_notice_id',
    ]);
  });

  it('names the columns it expected', () => {
    expect(parseCategoryCorrections('id,category\nOP1,supply\n')).toEqual({
      ok: false,
      issues: [{ code: 'missing_columns', columns: ['notice_id'] }],
    });
  });

  it('ignores extra columns and trailing blank lines', () => {
    const text =
      'notice_id,category,subcategory,title,notes\nOP1,it,,"Lot 2, servers",checked\n,,\n\n';
    expect(parseCategoryCorrections(text)).toEqual({
      ok: true,
      corrections: [{ line: 2, noticeId: 'OP1', category: 'it', subcategory: null }],
    });
  });

  it('reads an Excel file saved with a byte-order mark and semicolons', () => {
    const text = '\u{feff}notice_id;category;subcategory\r\nOP1;construction;\r\n';
    expect(parseCategoryCorrections(text)).toMatchObject({
      ok: true,
      corrections: [{ noticeId: 'OP1' }],
    });
  });

  it('refuses empty files, header-only files and broken quoting', () => {
    expect(parseCategoryCorrections('')).toEqual({ ok: false, issues: [{ code: 'empty_file' }] });
    expect(parseCategoryCorrections(csv())).toEqual({ ok: false, issues: [{ code: 'no_rows' }] });
    expect(parseCategoryCorrections(csv('OP1,"supply,'))).toEqual({
      ok: false,
      issues: [{ code: 'malformed_csv', line: 2 }],
    });
  });
});

describe('planCategoryCorrection', () => {
  const current = { category: 'consulting', subcategory: 'other', source: 'rules' } as const;

  it('writes nothing for an unedited row, which makes re-uploading an export harmless', () => {
    expect(
      planCategoryCorrection(current, { category: 'consulting', subcategory: 'other' }),
    ).toEqual({
      action: 'unchanged',
    });
  });

  it('applies a correction', () => {
    expect(planCategoryCorrection(current, { category: 'supply', subcategory: null })).toEqual({
      action: 'change',
      category: 'supply',
      subcategory: null,
    });
  });

  it('drops a sub-direction outside Consulting', () => {
    expect(planCategoryCorrection(current, { category: 'supply', subcategory: 'audit' })).toEqual({
      action: 'change',
      category: 'supply',
      subcategory: null,
    });
    const unchanged = { category: 'supply', subcategory: null, source: 'rules' } as const;
    expect(
      planCategoryCorrection(unchanged, { category: 'supply', subcategory: 'audit' }).action,
    ).toBe('unchanged');
  });

  it('leaves a row a person already decided alone', () => {
    const manual = { category: 'supply', subcategory: null, source: 'manual' } as const;
    expect(planCategoryCorrection(manual, { category: 'it', subcategory: null })).toEqual({
      action: 'protected',
    });
  });

  it('may correct rules, agent and AI rows, and unclassified ones', () => {
    for (const source of ['rules', 'agent', 'ai', null] as const) {
      expect(
        planCategoryCorrection({ ...current, source }, { category: 'it', subcategory: null })
          .action,
      ).toBe('change');
    }
  });
});

describe('export', () => {
  const row: CategoryReviewExportRow = {
    noticeId: 'OP1',
    category: 'consulting',
    subcategory: 'other',
    title: 'Procurement of\ntractors, "heavy"',
    projectName: null,
    country: 'Uzbekistan',
    procurementGroup: 'GO',
    procurementMethodCode: 'ICB',
    supplierName: '=HYPERLINK("http://evil")',
    supplierCountry: 'Uzbekistan',
    contractPrice: '100.00',
    currency: 'UZS',
    awardDate: '2026-06-01',
    categorySource: 'rules',
    onPanel: true,
    sourceUrl: 'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP1',
  };

  it('carries enough to judge the row, and round-trips through the parser', () => {
    const text = `${categoryReviewHeader()}\n${formatCategoryReviewRow(row)}\n`;
    expect(text).toContain('notice_id,category,subcategory,title');
    const parsed = parseCsv(text);
    expect(parsed.ok && parsed.records[1]?.cells.slice(0, 4)).toEqual([
      'OP1',
      'consulting',
      'other',
      'Procurement of tractors, "heavy"',
    ]);
    expect(parseCategoryCorrections(text)).toMatchObject({
      ok: true,
      corrections: [{ noticeId: 'OP1' }],
    });
  });

  it('neuters a cell a spreadsheet would run as a formula', () => {
    const parsed = parseCsv(formatCategoryReviewRow(row));
    expect(parsed.ok && parsed.records[0]?.cells[8]).toBe(`'=HYPERLINK("http://evil")`);
  });
});

describe('csv primitives', () => {
  it('parses quoted separators, escaped quotes and embedded newlines', () => {
    expect(parseCsv('a,"b,c","d ""e""","f\ng"\r\nh,i,j,k')).toEqual({
      ok: true,
      records: [
        { line: 1, cells: ['a', 'b,c', 'd "e"', 'f\ng'] },
        { line: 3, cells: ['h', 'i', 'j', 'k'] },
      ],
    });
  });

  it('detects the separator from the header', () => {
    expect(detectDelimiter('a;b;c\n1,2;3')).toBe(';');
    expect(detectDelimiter('a\tb\n')).toBe('\t');
    expect(detectDelimiter('a')).toBe(',');
  });

  it('writes numbers and nulls plainly', () => {
    expect(formatCsvRow([1.5, null, ' padded', '-5'])).toBe(`1.5,," padded",'-5`);
  });
});
