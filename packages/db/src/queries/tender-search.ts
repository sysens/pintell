import { BANK_NOTICE_ID_PREFIXES } from '@pintell/contracts';
import { inArray, type SQL, sql } from 'drizzle-orm';

import { notices } from '../schema/tenders.js';

/**
 * `websearch_to_tsquery` over the stored `search_vector` (English
 * configuration). Accents are folded exactly as the vector folds them
 * (`immutable_unaccent`), so "électrification" and "electrification", or
 * "Türkiye" and "Turkiye", are one search.
 */
export function noticeSearchQuery(q: string): SQL {
  return sql`websearch_to_tsquery('english', immutable_unaccent(${q}))`;
}

/**
 * One word that could be an id: letters, digits and the separators ids use,
 * with a digit somewhere — every id has one, and "road" is only ever a word.
 */
const ID_TOKEN = /^(?=.*\d)[A-Za-z0-9][A-Za-z0-9._/-]{2,79}$/u;
/**
 * What precedes a bank's own number in a notice id, plus the prefix the IFI
 * Aggregator gives ADB's invitations for bids (`ADB-TENDER-1190201`).
 */
const NUMBER_PREFIXES = [...new Set([...Object.values(BANK_NOTICE_ID_PREFIXES), 'ADB-TENDER-'])];

/**
 * The notice and project ids a one-word search may be naming, as stored:
 * the word itself and in capitals (`op00477669`, `P162263`), a bare bank
 * number under every bank's prefix (`39962859` → `EBRD-39962859`,
 * `128167` → `ADB-CSRN-128167`), and ADB's printed project number in its
 * stored form (`E-060160-001` → `60160-001`). Empty for anything else, so a
 * phrase or a plain word is only ever a text search.
 */
export function searchedIds(q: string): string[] {
  const token = q.trim();
  if (!ID_TOKEN.test(token)) {
    return [];
  }
  const upper = token.toUpperCase();
  const numbered = /^\d+$/u.test(token) ? NUMBER_PREFIXES.map((prefix) => `${prefix}${token}`) : [];
  const adbProject = /^E-0*(\d{5}-\d{3})$/u.exec(upper)?.[1];
  return [
    ...new Set([token, upper, ...numbered, ...(adbProject === undefined ? [] : [adbProject])]),
  ];
}

/**
 * The `q` filter: the stored vector (GIN index), or a notice or project whose
 * id the search names. Ids are not in the vector — a notice id is no word of
 * its text — so searching for the number printed on a bank's page found
 * nothing; both id probes are index lookups (primary key, `notices_project_id_idx`).
 */
export function searchCondition(q: string): SQL {
  const text = sql`${notices.searchVector} @@ ${noticeSearchQuery(q)}`;
  const ids = searchedIds(q);
  return ids.length === 0
    ? text
    : sql`(${text} or ${inArray(notices.id, ids)} or ${inArray(notices.projectId, ids)})`;
}

/** Sorts a notice the search names by id ahead of the text matches; null when it names none. */
export function namedFirst(q: string): SQL | null {
  const ids = searchedIds(q);
  return ids.length === 0 ? null : sql`(${inArray(notices.id, ids)}) desc`;
}
