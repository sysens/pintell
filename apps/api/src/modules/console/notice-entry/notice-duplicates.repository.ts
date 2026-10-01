import { Injectable } from '@nestjs/common';
import type { NoticeMatchField } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { notices } from '@pintell/db/schema';
import { and, inArray, ne, or, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { noticeColumns, type NoticeRow } from '../content/notice-rows.js';
import { containsPattern } from '../shared/sql.js';

/** What to look for; each part is optional, at least one is given. */
export interface DuplicateProbe {
  /** Ids the notice could be stored under (the bank id its number yields, the text as typed). */
  readonly ids: readonly string[];
  /** A bank number or reference compared with stored bid references, case-insensitively. */
  readonly reference: string | null;
  /** The title as typed. */
  readonly title: string | null;
  readonly excludeId: string | null;
}

export interface DuplicateRow {
  readonly notice: NoticeRow;
  readonly matchedOn: readonly NoticeMatchField[];
}

/** A handful is enough to decide; the form lists them all. */
const MAX_MATCHES = 10;

/**
 * Title likeness: the typed title inside a stored one, or pg_trgm's word
 * similarity over its threshold (0.6 by default). Both are served by the
 * trigram index on titles (`notices_title_trgm_idx`).
 */
function titleMatch(title: string): SQL {
  return sql`(${notices.title} ilike ${containsPattern(title)} or ${title} <% ${notices.title})`;
}

function referenceMatch(reference: string): SQL {
  return sql`lower(${notices.bidReference}) = lower(${reference})`;
}

function flag(clause: SQL | null): SQL<boolean> {
  return clause === null ? sql<boolean>`false` : sql<boolean>`coalesce(${clause}, false)`;
}

/** The lookup for a probe, or null when it gives nothing to look for. */
export function buildDuplicateQuery(db: DatabaseHandle['db'], probe: DuplicateProbe) {
  const byId = probe.ids.length === 0 ? null : inArray(notices.id, [...probe.ids]);
  const byReference = probe.reference === null ? null : referenceMatch(probe.reference);
  const byTitle = probe.title === null ? null : titleMatch(probe.title);
  const clauses = [byId, byReference, byTitle].filter((clause) => clause !== null);
  if (clauses.length === 0) {
    return null;
  }
  // Only real expressions go in ORDER BY: Postgres reads a bare `0` there as a column position.
  const ordering = [
    ...(byId === null ? [] : [sql`${flag(byId)} desc`]),
    ...(probe.title === null ? [] : [sql`word_similarity(${probe.title}, ${notices.title}) desc`]),
  ];
  return db
    .select({
      ...noticeColumns,
      idMatch: flag(byId),
      referenceMatch: flag(byReference),
      titleMatch: flag(byTitle),
    })
    .from(notices)
    .where(
      and(or(...clauses), probe.excludeId === null ? undefined : ne(notices.id, probe.excludeId)),
    )
    .orderBy(...ordering, notices.id)
    .limit(MAX_MATCHES);
}

/** Notices an operator may be entering again (the console form's duplicate check). */
@Injectable()
export class NoticeDuplicatesRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async find(probe: DuplicateProbe): Promise<DuplicateRow[]> {
    const query = buildDuplicateQuery(this.database.db, probe);
    if (query === null) {
      return [];
    }
    const rows = await query;
    return rows.map(({ idMatch, referenceMatch: onReference, titleMatch: onTitle, ...notice }) => {
      const matchedOn: NoticeMatchField[] = [];
      if (idMatch) {
        matchedOn.push('id');
      }
      if (onReference) {
        matchedOn.push('reference');
      }
      if (onTitle) {
        matchedOn.push('title');
      }
      return { notice, matchedOn };
    });
  }
}
