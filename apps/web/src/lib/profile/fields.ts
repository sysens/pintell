import type {
  ProfileFieldKind,
  ProfileFieldSpec,
  ProfileRecord,
  ProfileValue,
} from '@pintell/contracts';
import { z } from 'zod';

/**
 * One editable value, the same shape for every kind so the form stays flat:
 * `value` holds text, a number, a year, an amount, or `yes`/`no` for a flag;
 * `currency` is used by money only. An empty `value` means "not declared" —
 * never zero and never "no".
 */
export const fieldValueSchema = z.object({
  value: z.string().max(2000),
  currency: z.string().max(3),
});
export type FieldValue = z.infer<typeof fieldValueSchema>;

export const EMPTY_FIELD: FieldValue = { value: '', currency: '' };

const CURRENCY = /^[A-Z]{3}$/;
const DECIMAL = /^\d+(\.\d{1,2})?$/;

export type FieldIssue = 'amount' | 'currency' | 'number' | 'year' | 'flag';

/** Why a filled value is invalid for its kind; null when it is valid or empty. */
export function fieldIssue(
  kind: ProfileFieldKind,
  field: FieldValue,
  currentYear: number,
): FieldIssue | null {
  const value = field.value.trim();
  if (value === '') {
    return null;
  }
  switch (kind) {
    case 'money':
      if (!DECIMAL.test(value)) {
        return 'amount';
      }
      return CURRENCY.test(field.currency) ? null : 'currency';
    case 'number':
      return DECIMAL.test(value) ? null : 'number';
    case 'year': {
      const year = Number(value);
      return /^\d{4}$/.test(value) && year >= 1950 && year <= currentYear + 10 ? null : 'year';
    }
    case 'boolean':
      return value === 'yes' || value === 'no' ? null : 'flag';
    case 'text':
      return null;
  }
}

/** Adds an issue per invalid field, on the value or (for a missing currency) the currency. */
export function checkFields(
  specs: readonly ProfileFieldSpec[],
  values: Record<string, FieldValue>,
  path: (string | number)[],
  ctx: z.RefinementCtx,
  currentYear: number,
): void {
  for (const spec of specs) {
    const issue = fieldIssue(spec.kind, values[spec.key] ?? EMPTY_FIELD, currentYear);
    if (issue !== null) {
      ctx.addIssue({
        code: 'custom',
        path: [...path, spec.key, issue === 'currency' ? 'currency' : 'value'],
        message: issue,
      });
    }
  }
}

/** A stored value as a form field; an absent or null value is an empty (undeclared) field. */
export function toField(kind: ProfileFieldKind, stored: ProfileValue | undefined): FieldValue {
  if (stored === undefined || stored === null) {
    return EMPTY_FIELD;
  }
  if (typeof stored === 'object') {
    return { value: String(stored.amount), currency: stored.currency };
  }
  if (typeof stored === 'boolean') {
    return { value: stored ? 'yes' : 'no', currency: '' };
  }
  return { value: kind === 'boolean' ? '' : String(stored), currency: '' };
}

/** The stored value for a form field, or undefined for "not declared" (the key is then left out). */
export function fromField(kind: ProfileFieldKind, field: FieldValue): ProfileValue | undefined {
  const value = field.value.trim();
  if (value === '') {
    return undefined;
  }
  switch (kind) {
    case 'money':
      return { amount: Number(value), currency: field.currency };
    case 'number':
    case 'year':
      return Number(value);
    case 'boolean':
      return value === 'yes';
    case 'text':
      return value;
  }
}

export function toRecord(
  specs: readonly ProfileFieldSpec[],
  row: ProfileRecord,
): Record<string, FieldValue> {
  return Object.fromEntries(specs.map((spec) => [spec.key, toField(spec.kind, row[spec.key])]));
}

export function fromRecord(
  specs: readonly ProfileFieldSpec[],
  row: Record<string, FieldValue>,
): ProfileRecord {
  const record: ProfileRecord = {};
  for (const spec of specs) {
    const stored = fromField(spec.kind, row[spec.key] ?? EMPTY_FIELD);
    if (stored !== undefined) {
      record[spec.key] = stored;
    }
  }
  return record;
}
