import type { ProfileCollectionSpec, ProfileRecord } from '@pintell/contracts';

import type { FieldValue } from './fields';

/**
 * A hidden field of a form row read from storage: the index of the stored
 * record it came from, so saving can keep that record's fields the editor
 * does not show. A row the vendor adds has none. Record keys are
 * `[a-z0-9_]` and never start with two underscores.
 */
export const ROW_ORIGIN = '__row';

/**
 * The fields of a stored record the editor does not show: a legacy field a
 * newer one replaced (a contract's single `value`) or another client's key.
 */
export function keptRecordFields(
  spec: ProfileCollectionSpec,
  record: ProfileRecord | undefined,
): ProfileRecord {
  if (record === undefined) {
    return {};
  }
  const shown = new Set(spec.fields.map((field) => field.key));
  return Object.fromEntries(Object.entries(record).filter(([key]) => !shown.has(key)));
}

/** The stored record a form row came from; undefined for a new row. */
export function rowOrigin(
  row: Readonly<Record<string, FieldValue>>,
  stored: readonly ProfileRecord[],
): ProfileRecord | undefined {
  const origin = row[ROW_ORIGIN]?.value;
  if (origin === undefined || !/^\d+$/.test(origin)) {
    return undefined;
  }
  return stored[Number(origin)];
}
