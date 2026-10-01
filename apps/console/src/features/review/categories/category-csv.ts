import {
  categoryImportBodySchema,
  categoryImportRowSchema,
  type CategoryExportRow,
  type CategoryImportBody,
  type CategoryImportRow,
} from '@pintell/contracts';

import { detectDelimiter, formatCsv, parseCsv, stripBom, type CsvDelimiter } from './csv';

/**
 * The category review file (legacy D41, `@pintell/domain` `tenders/category-review.ts`).
 * `notice_id`, `category` and `subcategory` are the columns read back; the rest are there
 * so a row can be judged without opening the site.
 */
export const EXPORT_COLUMNS = [
  'notice_id',
  'category',
  'subcategory',
  'title',
  'countries',
  'notice_type',
  'procurement_group',
  'procurement_method',
  'audience',
  'category_source',
  'confidence',
  'rationale',
] as const;

/** `categoryImportBodySchema` takes at most this many rows in one request. */
export const MAX_IMPORT_ROWS = 5000;

const flat = (value: string | null): string | null =>
  value === null ? null : value.replace(/\s+/g, ' ').trim();

/** The export file: header, one line per notice, BOM and CRLF so Excel opens it as UTF-8. */
export function categoryExportCsv(
  rows: readonly CategoryExportRow[],
  delimiter: CsvDelimiter,
): string {
  return formatCsv(
    [
      EXPORT_COLUMNS,
      ...rows.map((row) => [
        row.noticeId,
        row.category,
        row.subcategory,
        flat(row.title),
        row.countries.join('; '),
        row.noticeType,
        row.procurementGroup,
        row.procurementMethodName,
        row.audience,
        row.categorySource,
        row.confidence,
        flat(row.rationale),
      ]),
    ],
    delimiter,
  );
}

export type ImportProblem =
  | { code: 'missingNoticeId' }
  | { code: 'invalidNoticeId' }
  | { code: 'invalidCategory'; value: string }
  | { code: 'invalidSubcategory'; value: string }
  | { code: 'subcategoryNotConsulting' }
  | { code: 'duplicate'; line: number };

export type ImportRowStatus = 'valid' | 'invalid' | 'duplicate';

export interface ImportPreviewRow {
  /** The line the record starts on, as a spreadsheet numbers it. */
  line: number;
  noticeId: string;
  category: string;
  subcategory: string | null;
  status: ImportRowStatus;
  problems: ImportProblem[];
}

export type ImportFileIssue =
  | { code: 'empty' }
  | { code: 'malformed'; line: number }
  | { code: 'missingColumns'; columns: string[] }
  | { code: 'noRows' }
  | { code: 'tooManyRows'; count: number };

export type ImportPreview =
  | { ok: false; issue: ImportFileIssue }
  | {
      ok: true;
      rows: ImportPreviewRow[];
      valid: number;
      invalid: number;
      duplicates: number;
      /** Set only when every row is valid and unique: the import is all or nothing. */
      body: CategoryImportBody | null;
    };

const REQUIRED_COLUMNS = ['notice_id', 'category'] as const;

function problemsOf(
  noticeId: string,
  category: string,
  subcategory: string | null,
): { row: CategoryImportRow | null; problems: ImportProblem[] } {
  const parsed = categoryImportRowSchema.safeParse({ noticeId, category, subcategory });
  if (parsed.success) {
    return { row: parsed.data, problems: [] };
  }
  const problems: ImportProblem[] = [];
  const add = (problem: ImportProblem) => {
    if (!problems.some((known) => known.code === problem.code)) {
      problems.push(problem);
    }
  };
  for (const issue of parsed.error.issues) {
    const [field] = issue.path;
    if (field === 'noticeId') {
      add({ code: noticeId === '' ? 'missingNoticeId' : 'invalidNoticeId' });
    } else if (field === 'category') {
      add({ code: 'invalidCategory', value: category });
    } else if (field === 'subcategory') {
      // The contract's refinement: a subcategory only on a consulting notice.
      add(
        issue.code === 'custom'
          ? { code: 'subcategoryNotConsulting' }
          : { code: 'invalidSubcategory', value: subcategory ?? '' },
      );
    }
  }
  return { row: null, problems };
}

/**
 * Reads an edited export and checks every row against the contract before anything is
 * sent. Blank lines (as spreadsheets leave at the end) are skipped; other columns are
 * ignored; category and subcategory are compared lower-case, as the API stores them.
 */
export function parseCategoryImport(text: string): ImportPreview {
  if (stripBom(text).trim() === '') {
    return { ok: false, issue: { code: 'empty' } };
  }
  const parsed = parseCsv(text, detectDelimiter(text));
  if (!parsed.ok) {
    return { ok: false, issue: { code: 'malformed', line: parsed.line } };
  }
  const [header, ...records] = parsed.records;
  const columns = (header?.cells ?? []).map((cell) => cell.trim().toLowerCase());
  const missing = REQUIRED_COLUMNS.filter((column) => !columns.includes(column));
  if (missing.length > 0) {
    return { ok: false, issue: { code: 'missingColumns', columns: missing } };
  }
  const cellOf = (cells: readonly string[], column: string): string => {
    const index = columns.indexOf(column);
    return index === -1 ? '' : (cells[index]?.trim() ?? '');
  };
  const filled = records.filter(({ cells }) =>
    ['notice_id', 'category', 'subcategory'].some((column) => cellOf(cells, column) !== ''),
  );
  if (filled.length === 0) {
    return { ok: false, issue: { code: 'noRows' } };
  }
  if (filled.length > MAX_IMPORT_ROWS) {
    return { ok: false, issue: { code: 'tooManyRows', count: filled.length } };
  }

  const firstLine = new Map<string, number>();
  const accepted: CategoryImportRow[] = [];
  const rows = filled.map(({ line, cells }): ImportPreviewRow => {
    const noticeId = cellOf(cells, 'notice_id');
    const category = cellOf(cells, 'category').toLowerCase();
    const written = cellOf(cells, 'subcategory').toLowerCase();
    const subcategory = written === '' ? null : written;
    const { row, problems } = problemsOf(noticeId, category, subcategory);
    const seen = noticeId === '' ? undefined : firstLine.get(noticeId);
    if (seen === undefined && noticeId !== '') {
      firstLine.set(noticeId, line);
    }
    if (seen !== undefined) {
      problems.push({ code: 'duplicate', line: seen });
    }
    if (row !== null && problems.length === 0) {
      accepted.push(row);
    }
    const status: ImportRowStatus = problems.some((problem) => problem.code !== 'duplicate')
      ? 'invalid'
      : problems.length > 0
        ? 'duplicate'
        : 'valid';
    return { line, noticeId, category, subcategory, status, problems };
  });

  const count = (status: ImportRowStatus) => rows.filter((row) => row.status === status).length;
  const valid = count('valid');
  const body =
    valid === rows.length ? categoryImportBodySchema.safeParse({ rows: accepted }) : null;
  return {
    ok: true,
    rows,
    valid,
    invalid: count('invalid'),
    duplicates: count('duplicate'),
    body: body?.success === true ? body.data : null,
  };
}
