import type { DocumentFormat, DocumentOrigin, DocumentStatus } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import {
  documents,
  documentSpans,
  documentTexts,
  isOpportunityNotice,
  noticeDocuments,
  notices,
  similarAwards,
} from '@pintell/db/schema';
import type { PdfSpan } from '@pintell/documents/extract';
import {
  pendingSources,
  type PendingSources,
  SIMILAR_AWARDS_ALGO_VERSION,
  type WarmedIndex,
  warmVectorIndexes,
} from '@pintell/search';
import { Inject, Injectable } from '@nestjs/common';
import { and, arrayOverlaps, asc, eq, gte, sql } from 'drizzle-orm';
import { z } from 'zod';

import { DATABASE } from '../../infra/tokens.js';

export interface IndexableNotice {
  readonly id: string;
  readonly noticeType: string | null;
  readonly bodyHtml: string | null;
  readonly deadlineAt: Date | null;
}

export interface IndexableDocument {
  readonly id: string;
  readonly origin: DocumentOrigin;
  readonly ownerOrganizationId: string | null;
  readonly format: DocumentFormat | null;
  readonly status: DocumentStatus;
  readonly storageKey: string | null;
  readonly text: string | null;
  /** The notice its chunks are filed under: the first that linked it; null when none did. */
  readonly noticeId: string | null;
}

export interface StaleNeighbourQuery {
  readonly now: Date;
  /** Canonical focus members; null when the group is unknown (then every open notice). */
  readonly members: readonly string[] | null;
  readonly staleBefore: Date;
  readonly limit: number;
}

export abstract class IndexStore {
  abstract notice(noticeId: string): Promise<IndexableNotice | null>;
  abstract document(documentId: string): Promise<IndexableDocument | null>;
  /** The PDF line index, in reading order. */
  abstract spans(documentId: string): Promise<PdfSpan[]>;
  abstract pendingSources(options: {
    readonly embedModel: string;
    readonly limit: number;
  }): Promise<PendingSources>;
  /** Open focus notices whose neighbour list is older than `staleBefore`, oldest first. */
  abstract staleOpenNeighbours(query: StaleNeighbourQuery): Promise<string[]>;
  abstract warm(): Promise<WarmedIndex[]>;
}

/** documents.id is a UUID; anything else cannot name a row and must not reach the query. */
const documentIdSchema = z.uuid();

@Injectable()
export class DrizzleIndexStore extends IndexStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async notice(noticeId: string): Promise<IndexableNotice | null> {
    const [row] = await this.db
      .select({
        id: notices.id,
        noticeType: notices.noticeType,
        bodyHtml: notices.bodyHtml,
        deadlineAt: notices.deadlineAt,
      })
      .from(notices)
      .where(eq(notices.id, noticeId));
    return row ?? null;
  }

  async document(documentId: string): Promise<IndexableDocument | null> {
    if (!documentIdSchema.safeParse(documentId).success) {
      return null;
    }
    const [row] = await this.db
      .select({
        id: documents.id,
        origin: documents.origin,
        ownerOrganizationId: documents.ownerOrganizationId,
        format: documents.format,
        status: documents.status,
        storageKey: documents.storageKey,
        text: documentTexts.text,
      })
      .from(documents)
      .leftJoin(documentTexts, eq(documentTexts.documentId, documents.id))
      .where(eq(documents.id, documentId));
    if (row === undefined) {
      return null;
    }
    const [link] = await this.db
      .select({ noticeId: noticeDocuments.noticeId })
      .from(noticeDocuments)
      .where(eq(noticeDocuments.documentId, documentId))
      .orderBy(asc(noticeDocuments.discoveredAt), asc(noticeDocuments.noticeId))
      .limit(1);
    return { ...row, noticeId: link?.noticeId ?? null };
  }

  spans(documentId: string): Promise<PdfSpan[]> {
    return this.db
      .select({
        spanId: documentSpans.spanId,
        page: documentSpans.page,
        ordinal: documentSpans.ordinal,
        text: documentSpans.text,
        x0: documentSpans.x0,
        top: documentSpans.top,
        x1: documentSpans.x1,
        bottom: documentSpans.bottom,
        pageWidth: documentSpans.pageWidth,
        pageHeight: documentSpans.pageHeight,
      })
      .from(documentSpans)
      .where(eq(documentSpans.documentId, documentId))
      .orderBy(asc(documentSpans.ordinal));
  }

  pendingSources(options: { embedModel: string; limit: number }): Promise<PendingSources> {
    return pendingSources(this.db, options);
  }

  async staleOpenNeighbours(query: StaleNeighbourQuery): Promise<string[]> {
    // Correlated per open notice (a few dozen), read through the
    // (notice_id, score) index, rather than aggregating the whole table.
    const newest = sql`(select max(${similarAwards.computedAt}) from ${similarAwards} where ${similarAwards.noticeId} = ${notices.id} and ${similarAwards.algoVersion} = ${SIMILAR_AWARDS_ALGO_VERSION})`;
    const rows = await this.db
      .select({ id: notices.id })
      .from(notices)
      .where(
        and(
          isOpportunityNotice(),
          gte(notices.deadlineAt, query.now),
          query.members === null ? undefined : arrayOverlaps(notices.countries, [...query.members]),
          sql`${newest} < ${query.staleBefore.toISOString()}::timestamptz`,
        ),
      )
      .orderBy(sql`${newest} asc`, asc(notices.id))
      .limit(query.limit);
    return rows.map((row) => row.id);
  }

  warm(): Promise<WarmedIndex[]> {
    return warmVectorIndexes(this.db);
  }
}
