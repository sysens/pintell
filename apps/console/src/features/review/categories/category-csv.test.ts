import { categoryImportBodySchema, type CategoryExportRow } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { categoryExportCsv, parseCategoryImport, type ImportPreview } from './category-csv';
import { CSV_BOM, parseCsv } from './csv';

function rowsOf(preview: ImportPreview) {
  if (!preview.ok) {
    throw new Error(`Expected a preview, got ${preview.issue.code}`);
  }
  return preview;
}

describe('parseCategoryImport', () => {
  it('reads an Excel file saved with a byte-order mark and ";" separators', () => {
    const text = `${CSV_BOM}notice_id;category;subcategory;title\r\nOP001;Consulting;Audit;Audit services\r\nOP002;supply;;Laptops\r\n`;
    const preview = rowsOf(parseCategoryImport(text));
    expect(preview.rows.map((row) => row.status)).toEqual(['valid', 'valid']);
    expect(preview.body).toEqual({
      rows: [
        { noticeId: 'OP001', category: 'consulting', subcategory: 'audit' },
        { noticeId: 'OP002', category: 'supply', subcategory: null },
      ],
    });
  });

  it('ignores other columns, even quoted ones holding commas, quotes and line breaks', () => {
    const text = [
      'title,notice_id,rationale,category,subcategory',
      '"Roads, bridges","OP010","Said ""works""\non two lines",construction,',
      '  ,  ,  ,  ,  ',
      '',
    ].join('\n');
    const preview = rowsOf(parseCategoryImport(text));
    expect(preview.rows).toEqual([
      {
        line: 2,
        noticeId: 'OP010',
        category: 'construction',
        subcategory: null,
        status: 'valid',
        problems: [],
      },
    ]);
    expect(preview.body?.rows).toHaveLength(1);
  });

  it('refuses a file without the notice_id or category column', () => {
    expect(parseCategoryImport('id,category\nOP1,supply\n')).toEqual({
      ok: false,
      issue: { code: 'missingColumns', columns: ['notice_id'] },
    });
    expect(parseCategoryImport('notice_id;subcategory\nOP1;audit\n')).toEqual({
      ok: false,
      issue: { code: 'missingColumns', columns: ['category'] },
    });
  });

  it('refuses an empty file, a header without rows and an unclosed quote', () => {
    expect(parseCategoryImport(`${CSV_BOM}  \n`)).toEqual({ ok: false, issue: { code: 'empty' } });
    expect(parseCategoryImport('notice_id,category\n,\n')).toEqual({
      ok: false,
      issue: { code: 'noRows' },
    });
    expect(parseCategoryImport('notice_id,category\n"OP1,supply\n')).toEqual({
      ok: false,
      issue: { code: 'malformed', line: 2 },
    });
  });

  it('flags an unknown category and blocks the import', () => {
    const preview = rowsOf(parseCategoryImport('notice_id,category\nOP1,roads\nOP2,it\n'));
    expect(preview.rows[0]).toMatchObject({
      status: 'invalid',
      problems: [{ code: 'invalidCategory', value: 'roads' }],
    });
    expect(preview.valid).toBe(1);
    expect(preview.invalid).toBe(1);
    expect(preview.body).toBeNull();
  });

  it('flags a subcategory on a notice that is not consulting, and an unknown subcategory', () => {
    const text = 'notice_id,category,subcategory\nOP1,supply,audit\nOP2,consulting,roads\n';
    const preview = rowsOf(parseCategoryImport(text));
    expect(preview.rows.map((row) => row.problems)).toEqual([
      [{ code: 'subcategoryNotConsulting' }],
      [{ code: 'invalidSubcategory', value: 'roads' }],
    ]);
    expect(preview.body).toBeNull();
  });

  it('flags a missing or malformed notice id', () => {
    const preview = rowsOf(parseCategoryImport('notice_id,category\n,supply\nOP 1,supply\n'));
    expect(preview.rows.map((row) => row.problems)).toEqual([
      [{ code: 'missingNoticeId' }],
      [{ code: 'invalidNoticeId' }],
    ]);
  });

  it('marks a repeated notice id as a duplicate of its first line', () => {
    const text = 'notice_id,category\nOP1,supply\nOP2,it\nOP1,services\n';
    const preview = rowsOf(parseCategoryImport(text));
    expect(preview.rows[2]).toMatchObject({
      line: 4,
      status: 'duplicate',
      problems: [{ code: 'duplicate', line: 2 }],
    });
    expect(preview.duplicates).toBe(1);
    expect(preview.body).toBeNull();
  });

  it('refuses more rows than one import takes', () => {
    const lines = ['notice_id,category'];
    for (let index = 0; index < 5001; index += 1) {
      lines.push(`OP${String(index)},supply`);
    }
    expect(parseCategoryImport(lines.join('\n'))).toEqual({
      ok: false,
      issue: { code: 'tooManyRows', count: 5001 },
    });
  });

  it('turns an all-valid file into a body the contract accepts', () => {
    const text = 'notice_id,category,subcategory\nOP1,consulting,training\nOP2,other,\n';
    const preview = rowsOf(parseCategoryImport(text));
    expect(preview.invalid + preview.duplicates).toBe(0);
    expect(categoryImportBodySchema.safeParse(preview.body).success).toBe(true);
  });
});

describe('categoryExportCsv', () => {
  const row: CategoryExportRow = {
    noticeId: 'OP123',
    title: '  =Supply of\n"laptops", lot 2 ',
    countries: ['Uzbekistan', 'Kazakhstan'],
    noticeType: 'Invitation for Bids',
    procurementGroup: 'GO',
    procurementMethodName: null,
    category: 'consulting',
    subcategory: 'it_advisory',
    audience: 'firm',
    categorySource: 'ai',
    confidence: 0.42,
    rationale: null,
  };

  it('writes the header and quotes, neuters and flattens cells', () => {
    const text = categoryExportCsv([row], ',');
    expect(text.startsWith(CSV_BOM)).toBe(true);
    expect(text.split('\r\n')).toEqual([
      `${CSV_BOM}notice_id,category,subcategory,title,countries,notice_type,procurement_group,procurement_method,audience,category_source,confidence,rationale`,
      `OP123,consulting,it_advisory,"'=Supply of ""laptops"", lot 2",Uzbekistan; Kazakhstan,Invitation for Bids,GO,,firm,ai,0.42,`,
      '',
    ]);
  });

  it('round-trips through the import with ";" as the separator', () => {
    const text = categoryExportCsv([row], ';');
    const parsed = parseCsv(text, ';');
    expect(parsed.ok && parsed.records[1]?.cells[4]).toBe('Uzbekistan; Kazakhstan');
    expect(rowsOf(parseCategoryImport(text)).body).toEqual({
      rows: [{ noticeId: 'OP123', category: 'consulting', subcategory: 'it_advisory' }],
    });
  });
});
