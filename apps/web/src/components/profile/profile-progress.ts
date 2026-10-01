import type { ProfileFieldSpec } from '@pintell/contracts';

import type { CollectionState, FieldValue } from '@/lib/profile/form';

export interface DeclaredCount {
  declared: number;
  total: number;
}

/** The basics a verdict reads: name, kind, home country, sectors and countries of work. */
export function basicsDeclared(values: {
  name: string;
  kind: string;
  country: string;
  sectors: readonly string[];
  countries: readonly string[];
}): DeclaredCount {
  const answered = [
    values.name.trim() !== '',
    values.kind !== '',
    values.country !== '',
    values.sectors.length > 0,
    values.countries.length > 0,
  ];
  return { declared: answered.filter(Boolean).length, total: answered.length };
}

/**
 * How many of the scalar fields hold an answer. An empty field is a question,
 * not a "no", so it is simply not counted; an amount counts only with its
 * currency, as a figure without one cannot be compared with a threshold.
 */
export function scalarsDeclared(
  specs: readonly ProfileFieldSpec[],
  scalars: Readonly<Record<string, FieldValue | undefined>>,
): DeclaredCount {
  const declared = specs.filter((spec) => {
    const field = scalars[spec.key];
    if (field === undefined || field.value.trim() === '') {
      return false;
    }
    return spec.kind !== 'money' || field.currency !== '';
  }).length;
  return { declared, total: specs.length };
}

/** A collection is answered once it says "we have none" or lists at least one record. */
export function collectionAnswered(
  collection:
    { state: CollectionState; rows: readonly Readonly<Record<string, FieldValue>>[] } | undefined,
): boolean {
  if (collection === undefined) {
    return false;
  }
  return collection.state === 'none' || (collection.state === 'rows' && collection.rows.length > 0);
}
