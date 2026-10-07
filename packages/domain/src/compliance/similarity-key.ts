import type { ProfileRecord, ProfileValue, RecordFilter } from '@pintell/contracts';

/**
 * What a similarity reader sees of a project: its subject, never its amounts,
 * dates or role — code has already decided those, and they are no business of
 * a judgement about the kind of work.
 */
export const SIMILARITY_FIELDS = [
  'title',
  'description',
  'sector',
  'subsectors',
  'services',
  'client',
  'country',
] as const;

function canonical(value: ProfileValue): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => JSON.stringify(entry)).join(',')}]`;
  }
  return `{"amount":${JSON.stringify(value.amount)},"currency":${JSON.stringify(value.currency)}}`;
}

/** FNV-1a, 32 bits: one organization's questions are few, and a collision only lends an answer. */
function fnv(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * The identity of one similarity question: one leaf of a criterion (its
 * filters) and one project as the reader sees it. A "similar" answer settles
 * that leaf only — never another leaf of the same criterion — and editing the
 * project's subject asks again, while editing an amount or a year does not:
 * those are decided by code and the reader never saw them.
 */
export function similarityKey(filters: readonly RecordFilter[], record: ProfileRecord): string {
  const subject = SIMILARITY_FIELDS.map(
    (key) => `${key}:${canonical(Object.hasOwn(record, key) ? (record[key] ?? null) : null)}`,
  ).join(',');
  return fnv(`${JSON.stringify(filters)}|${subject}`);
}
