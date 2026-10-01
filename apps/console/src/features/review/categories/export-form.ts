import type { CategoryExportParams } from '@pintell/api-client';
import {
  categoryExportQuerySchema,
  type CategorySource,
  type TenderCategory,
} from '@pintell/contracts';

/** `categoryExportQuerySchema` bounds and default for `limit`. */
export const MAX_EXPORT_ROWS = 5000;
export const DEFAULT_EXPORT_ROWS = 1000;

export type ExportDelimiter = ',' | ';';

export interface ExportFormValues {
  categories: TenderCategory[];
  sources: CategorySource[];
  maxConfidence: string;
  publishedFrom: string;
  publishedTo: string;
  limit: string;
  delimiter: ExportDelimiter;
}

export type ExportField = 'maxConfidence' | 'publishedFrom' | 'publishedTo' | 'limit';
export type ExportIssue = 'confidence' | 'date' | 'range' | 'limit';
export type ExportErrors = Partial<Record<ExportField, ExportIssue>>;

export const INITIAL_EXPORT: ExportFormValues = {
  categories: [],
  sources: [],
  maxConfidence: '',
  publishedFrom: '',
  publishedTo: '',
  limit: String(DEFAULT_EXPORT_ROWS),
  delimiter: ',',
};

/** The form with one text field replaced. */
export function withText(
  values: ExportFormValues,
  field: ExportField,
  text: string,
): ExportFormValues {
  switch (field) {
    case 'maxConfidence':
      return { ...values, maxConfidence: text };
    case 'publishedFrom':
      return { ...values, publishedFrom: text };
    case 'publishedTo':
      return { ...values, publishedTo: text };
    case 'limit':
      return { ...values, limit: text };
  }
}

function optional(value: string): string | undefined {
  const text = value.trim();
  return text === '' ? undefined : text;
}

function issueOf(field: string, code: string): [ExportField, ExportIssue] | null {
  switch (field) {
    case 'maxConfidence':
      return ['maxConfidence', 'confidence'];
    case 'limit':
      return ['limit', 'limit'];
    case 'publishedFrom':
      return ['publishedFrom', 'date'];
    case 'publishedTo':
      // The contract's refinement: the end of the range may not precede its start.
      return ['publishedTo', code === 'custom' ? 'range' : 'date'];
    default:
      return null;
  }
}

/** The export filters checked by the contract's query schema, or the fields to fix. */
export function toExportQuery(
  values: ExportFormValues,
): { ok: true; query: CategoryExportParams } | { ok: false; errors: ExportErrors } {
  const parsed = categoryExportQuerySchema.safeParse({
    category: values.categories.length === 0 ? undefined : values.categories,
    source: values.sources.length === 0 ? undefined : values.sources,
    maxConfidence: optional(values.maxConfidence),
    publishedFrom: optional(values.publishedFrom),
    publishedTo: optional(values.publishedTo),
    limit: optional(values.limit),
  });
  if (parsed.success) {
    return { ok: true, query: parsed.data };
  }
  const errors: ExportErrors = {};
  for (const issue of parsed.error.issues) {
    const [field] = issue.path;
    const found = typeof field === 'string' ? issueOf(field, issue.code) : null;
    if (found !== null) {
      errors[found[0]] ??= found[1];
    }
  }
  return { ok: false, errors };
}

/** `pintell-categories-2026-09-24.csv`, dated in the operator's own time zone. */
export function exportFileName(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  const date = `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `pintell-categories-${date}.csv`;
}

/** Hands text to the browser as a file download through a temporary object URL. */
export function downloadText(text: string, fileName: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  // Revoked on the next task: some browsers start reading the URL after `click` returns.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}
