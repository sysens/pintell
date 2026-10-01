import {
  CONSULTING_SUBCATEGORIES,
  TENDER_CATEGORIES,
  type CategorySource,
  type ConsultingSubcategory,
  type TenderCategory,
} from '@pintell/contracts';

import { detectDelimiter, formatCsvRow, parseCsv } from './csv.js';

/**
 * The operator category review: notices out as a spreadsheet, corrected
 * directions back in (legacy D41).
 *
 * Two properties make the round trip safe to repeat:
 * - An unchanged row is not written at all. Without that, one accidental
 *   re-upload of an unedited export would stamp the whole archive `manual` and
 *   freeze it against every later automatic correction.
 * - Validation is all-or-nothing. A half-applied spreadsheet is the one state
 *   nobody can reason about afterwards.
 */

/** The export columns. Everything past `subcategory` is there so a row can be judged without the site. */
export const CATEGORY_REVIEW_EXPORT_COLUMNS = [
  'notice_id',
  'category',
  'subcategory',
  'title',
  'project_name',
  'country',
  'procurement_group',
  'procurement_method_code',
  'supplier_name',
  'supplier_country',
  'contract_price',
  'currency',
  'award_date',
  'category_source',
  'on_panel',
  'source_url',
] as const;

/**
 * The only columns read back. Other columns are ignored, not rejected: a round
 * trip through a spreadsheet mangles dates and long numbers, none of which are
 * an operator's to correct here, and people keep notes in extra columns.
 */
export const CATEGORY_REVIEW_IMPORT_COLUMNS = ['notice_id', 'category', 'subcategory'] as const;

/** Bounds memory and review time; the whole legacy award archive was 16,806 rows. */
export const MAX_CORRECTION_ROWS = 50_000;
const MAX_ISSUES = 100;
const NOTICE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/;

export interface CategoryCorrection {
  readonly line: number;
  readonly noticeId: string;
  readonly category: TenderCategory;
  /** As written; `planCategoryCorrection` clears it outside Consulting. */
  readonly subcategory: ConsultingSubcategory | null;
}

export type CorrectionIssue =
  | { readonly code: 'empty_file' }
  | { readonly code: 'no_rows' }
  | { readonly code: 'malformed_csv'; readonly line: number }
  | { readonly code: 'missing_columns'; readonly columns: readonly string[] }
  | { readonly code: 'too_many_rows'; readonly limit: number }
  | { readonly code: 'invalid_notice_id'; readonly line: number; readonly value: string }
  | { readonly code: 'duplicate_notice_id'; readonly line: number; readonly value: string }
  | { readonly code: 'invalid_category'; readonly line: number; readonly value: string }
  | { readonly code: 'invalid_subcategory'; readonly line: number; readonly value: string };

export type CorrectionParseResult =
  | { readonly ok: true; readonly corrections: readonly CategoryCorrection[] }
  | { readonly ok: false; readonly issues: readonly CorrectionIssue[] };

const CATEGORIES: ReadonlySet<string> = new Set(TENDER_CATEGORIES);
const SUBCATEGORIES: ReadonlySet<string> = new Set(CONSULTING_SUBCATEGORIES);

function isCategory(value: string): value is TenderCategory {
  return CATEGORIES.has(value);
}

function isSubcategory(value: string): value is ConsultingSubcategory {
  return SUBCATEGORIES.has(value);
}

/**
 * Reads an edited export. Every row is validated before any is accepted, and
 * every problem is reported (up to 100) so one upload fixes them all.
 */
export function parseCategoryCorrections(text: string): CorrectionParseResult {
  if (text.replace(/^\u{feff}/u, '').trim() === '') {
    return { ok: false, issues: [{ code: 'empty_file' }] };
  }
  const parsed = parseCsv(text, detectDelimiter(text));
  if (!parsed.ok) {
    return { ok: false, issues: [{ code: 'malformed_csv', line: parsed.line }] };
  }
  const [header, ...rows] = parsed.records;
  const columns = (header?.cells ?? []).map((cell) => cell.trim().toLowerCase());
  const missing = ['notice_id', 'category'].filter((column) => !columns.includes(column));
  if (missing.length > 0) {
    return { ok: false, issues: [{ code: 'missing_columns', columns: missing }] };
  }
  if (rows.length > MAX_CORRECTION_ROWS) {
    return { ok: false, issues: [{ code: 'too_many_rows', limit: MAX_CORRECTION_ROWS }] };
  }

  const at = (cells: readonly string[], column: string): string =>
    cells[columns.indexOf(column)]?.trim() ?? '';
  const issues: CorrectionIssue[] = [];
  const corrections: CategoryCorrection[] = [];
  const seen = new Set<string>();
  for (const { line, cells } of rows) {
    const noticeId = at(cells, 'notice_id');
    if (noticeId === '') {
      continue; // A blank line at the end of a spreadsheet is not an error.
    }
    const category = at(cells, 'category').toLowerCase();
    const subcategory = at(cells, 'subcategory').toLowerCase();
    const before = issues.length;
    if (!NOTICE_ID.test(noticeId)) {
      issues.push({ code: 'invalid_notice_id', line, value: noticeId });
    } else if (seen.has(noticeId)) {
      issues.push({ code: 'duplicate_notice_id', line, value: noticeId });
    }
    seen.add(noticeId);
    if (!isCategory(category)) {
      issues.push({ code: 'invalid_category', line, value: category });
    }
    if (subcategory !== '' && !isSubcategory(subcategory)) {
      issues.push({ code: 'invalid_subcategory', line, value: subcategory });
    }
    if (issues.length >= MAX_ISSUES) {
      return { ok: false, issues: issues.slice(0, MAX_ISSUES) };
    }
    if (issues.length === before && isCategory(category)) {
      corrections.push({
        line,
        noticeId,
        category,
        subcategory: isSubcategory(subcategory) ? subcategory : null,
      });
    }
  }
  if (issues.length > 0) {
    return { ok: false, issues };
  }
  return corrections.length === 0
    ? { ok: false, issues: [{ code: 'no_rows' }] }
    : { ok: true, corrections };
}

/**
 * Sources a correction may replace. `manual` is absent: a person already spoke
 * for that row, and contradicting it should be a deliberate act, not a side
 * effect of re-uploading a stale file.
 */
const OVERWRITABLE: ReadonlySet<CategorySource | null> = new Set<CategorySource | null>([
  'rules',
  'agent',
  'ai',
  null,
]);

export type CorrectionPlan =
  | { readonly action: 'unchanged' }
  | { readonly action: 'protected' }
  | {
      readonly action: 'change';
      readonly category: TenderCategory;
      readonly subcategory: ConsultingSubcategory | null;
    };

/**
 * What applying one correction to a stored notice means. A written change is
 * recorded as `manual` with no confidence: a person did not compute one.
 */
export function planCategoryCorrection(
  current: {
    readonly category: TenderCategory;
    readonly subcategory: ConsultingSubcategory | null;
    readonly source: CategorySource | null;
  },
  correction: Pick<CategoryCorrection, 'category' | 'subcategory'>,
): CorrectionPlan {
  // A sub-direction exists only inside Consulting; elsewhere it would be a
  // claim about a trade the contract is not in.
  const subcategory = correction.category === 'consulting' ? correction.subcategory : null;
  if (current.category === correction.category && current.subcategory === subcategory) {
    return { action: 'unchanged' };
  }
  if (!OVERWRITABLE.has(current.source)) {
    return { action: 'protected' };
  }
  return { action: 'change', category: correction.category, subcategory };
}

export interface CategoryReviewExportRow {
  readonly noticeId: string;
  readonly category: TenderCategory;
  readonly subcategory: ConsultingSubcategory | null;
  readonly title: string | null;
  readonly projectName: string | null;
  readonly country: string | null;
  readonly procurementGroup: string | null;
  readonly procurementMethodCode: string | null;
  readonly supplierName: string | null;
  readonly supplierCountry: string | null;
  /** Exact decimal string, as stored. */
  readonly contractPrice: string | null;
  readonly currency: string | null;
  /** `YYYY-MM-DD`. */
  readonly awardDate: string | null;
  readonly categorySource: CategorySource | null;
  /** Whether the award names a winner (and so can reach the competitor panel). */
  readonly onPanel: boolean;
  /** Null for a hand-entered notice with no published page. */
  readonly sourceUrl: string | null;
}

const flat = (value: string | null): string | null =>
  value === null ? null : value.replace(/\s+/g, ' ').trim();

/** The export header line. */
export function categoryReviewHeader(): string {
  return formatCsvRow(CATEGORY_REVIEW_EXPORT_COLUMNS);
}

/** One export line, in `CATEGORY_REVIEW_EXPORT_COLUMNS` order. */
export function formatCategoryReviewRow(row: CategoryReviewExportRow): string {
  return formatCsvRow([
    row.noticeId,
    row.category,
    row.subcategory,
    flat(row.title),
    flat(row.projectName),
    row.country,
    row.procurementGroup,
    row.procurementMethodCode,
    flat(row.supplierName),
    row.supplierCountry,
    row.contractPrice,
    row.currency,
    row.awardDate,
    row.categorySource,
    row.onPanel ? 'yes' : 'no',
    row.sourceUrl ?? '',
  ]);
}
