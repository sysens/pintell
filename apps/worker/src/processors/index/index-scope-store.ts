import type { Database } from '@pintell/db';
import {
  documentTexts,
  indexedSources,
  noticeDocuments,
  notices,
  similarAwards,
} from '@pintell/db/schema';
import { staleIndexCondition } from '@pintell/search';
import { Inject, Injectable } from '@nestjs/common';
import { and, arrayOverlaps, eq, gt, inArray, isNotNull, ne, or, type SQL, sql } from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';

/** `count(*)` arrives as int8 text from the driver. */
const countAll = () => sql<number>`count(*)`.mapWith(Number);

export interface ScopeSelection {
  /** The embedder's model: sources embedded by another are stale. */
  readonly embedModel: string;
  /** Canonical focus members; null for the whole mirror, empty for "nothing" (unknown group). */
  readonly members: readonly string[] | null;
}

export interface NeighbourCandidateQuery {
  readonly algoVersion: number;
  readonly members: readonly string[] | null;
  /** Include notices that already hold a current list. */
  readonly recompute: boolean;
  readonly afterId: string | null;
  readonly limit: number;
}

/** The operator walks over the index (legacy `archive_to_qdrant`, `compute_similar_awards`). */
export abstract class IndexScopeStore {
  abstract countStale(selection: ScopeSelection): Promise<{ notices: number; documents: number }>;
  /** Stale notice ids after `afterId`, in id order. */
  abstract staleNotices(
    selection: ScopeSelection,
    afterId: string | null,
    limit: number,
  ): Promise<string[]>;
  /** Stale document ids after `afterId`, in id order. */
  abstract staleDocuments(
    selection: ScopeSelection,
    afterId: string | null,
    limit: number,
  ): Promise<string[]>;
  /** Indexed notices the neighbour finder can serve, in id order. */
  abstract neighbourCandidates(query: NeighbourCandidateQuery): Promise<string[]>;
}

function inGroup(members: readonly string[] | null): SQL | undefined {
  if (members === null) {
    return undefined;
  }
  if (members.length === 0) {
    return sql`false`;
  }
  return or(inArray(notices.country, [...members]), arrayOverlaps(notices.countries, [...members]));
}

const noticeKey = sql`'notice:' || ${notices.id}`;
const documentKey = sql`'document:' || ${documentTexts.documentId}::text`;

@Injectable()
export class DrizzleIndexScopeStore extends IndexScopeStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async countStale(selection: ScopeSelection): Promise<{ notices: number; documents: number }> {
    const [noticeRows, documentRows] = await Promise.all([
      this.db
        .select({ count: countAll() })
        .from(notices)
        .leftJoin(indexedSources, eq(indexedSources.sourceKey, noticeKey))
        .where(this.#noticeCondition(selection)),
      this.db
        .select({ count: countAll() })
        .from(documentTexts)
        .leftJoin(indexedSources, eq(indexedSources.sourceKey, documentKey))
        .where(this.#documentCondition(selection)),
    ]);
    return { notices: noticeRows[0]?.count ?? 0, documents: documentRows[0]?.count ?? 0 };
  }

  async staleNotices(
    selection: ScopeSelection,
    afterId: string | null,
    limit: number,
  ): Promise<string[]> {
    const rows = await this.db
      .select({ id: notices.id })
      .from(notices)
      .leftJoin(indexedSources, eq(indexedSources.sourceKey, noticeKey))
      .where(
        and(
          this.#noticeCondition(selection),
          afterId === null ? undefined : gt(notices.id, afterId),
        ),
      )
      .orderBy(notices.id)
      .limit(limit);
    return rows.map((row) => row.id);
  }

  async staleDocuments(
    selection: ScopeSelection,
    afterId: string | null,
    limit: number,
  ): Promise<string[]> {
    const rows = await this.db
      .select({ id: documentTexts.documentId })
      .from(documentTexts)
      .leftJoin(indexedSources, eq(indexedSources.sourceKey, documentKey))
      .where(
        and(
          this.#documentCondition(selection),
          afterId === null ? undefined : gt(documentTexts.documentId, afterId),
        ),
      )
      .orderBy(documentTexts.documentId)
      .limit(limit);
    return rows.map((row) => row.id);
  }

  async neighbourCandidates(query: NeighbourCandidateQuery): Promise<string[]> {
    const current = sql`exists (select 1 from ${similarAwards} where ${similarAwards.noticeId} = ${notices.id} and ${similarAwards.algoVersion} = ${query.algoVersion})`;
    const rows = await this.db
      .select({ id: notices.id })
      .from(notices)
      .innerJoin(indexedSources, eq(indexedSources.sourceKey, noticeKey))
      .where(
        and(
          eq(indexedSources.status, 'indexed'),
          // Mirrors `neighbourEligibility`: without a direction there is no
          // award pool to match against.
          ne(notices.category, 'unknown'),
          or(
            ne(notices.category, 'consulting'),
            and(isNotNull(notices.subcategory), ne(notices.subcategory, 'other')),
          ),
          query.recompute ? undefined : sql`not ${current}`,
          inGroup(query.members),
          query.afterId === null ? undefined : gt(notices.id, query.afterId),
        ),
      )
      .orderBy(notices.id)
      .limit(query.limit);
    return rows.map((row) => row.id);
  }

  #noticeCondition(selection: ScopeSelection): SQL | undefined {
    return and(
      sql`coalesce(${notices.bodyHtml}, '') <> ''`,
      staleIndexCondition({ embedModel: selection.embedModel }, sql`${notices.updatedAt}`),
      inGroup(selection.members),
    );
  }

  /** A document is in the focus scope through any focus notice that links it. */
  #documentCondition(selection: ScopeSelection): SQL | undefined {
    const linked =
      selection.members === null
        ? undefined
        : sql`exists (select 1 from ${noticeDocuments} inner join ${notices} on ${notices.id} = ${noticeDocuments.noticeId} where ${noticeDocuments.documentId} = ${documentTexts.documentId} and ${inGroup(selection.members)})`;
    return and(
      // octet_length reads the stored size; it never decompresses the text.
      sql`octet_length(${documentTexts.text}) > 0`,
      staleIndexCondition({ embedModel: selection.embedModel }, sql`${documentTexts.extractedAt}`),
      linked,
    );
  }
}
