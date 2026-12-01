import type { DocumentOrigin, DocumentStatus, JsonObject } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import {
  analysisRequests,
  documents,
  documentSpans,
  documentTexts,
  EXTRACTED_TEXT,
  isOpenOpportunity,
  noticeDocuments,
  notices,
  notifications,
} from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { and, arrayOverlaps, eq, exists, or, type SQL, sql } from 'drizzle-orm';
import { z } from 'zod';

import { DATABASE } from '../../infra/tokens.js';
import type { DocumentReadScope } from '../shared/focus.js';
import type { AttemptFailure, ExtractedContent } from './document-outcome.js';

/** A document row as fetch and upload processing read it. */
export interface StoredDocument {
  readonly id: string;
  readonly origin: DocumentOrigin;
  readonly url: string | null;
  readonly status: DocumentStatus;
  readonly attempts: number;
  readonly ownerOrganizationId: string | null;
  /** A captured file's key at its source (`console:<id>` for an operator's upload). */
  readonly sourceKey: string | null;
  readonly uploadedByUserId: string | null;
  readonly contentType: string | null;
  readonly sizeBytes: number | null;
  readonly filename: string | null;
}

/** The bytes' identity and where they are stored. */
export interface StoredBytes {
  readonly sha256: string;
  readonly storageKey: string;
  readonly sizeBytes: number;
  readonly contentType: string | null;
  readonly httpStatus: number | null;
  readonly filename: string | null;
}

export abstract class DocumentStore {
  abstract load(documentId: string): Promise<StoredDocument | null>;
  abstract recordFailure(documentId: string, failure: AttemptFailure): Promise<void>;
  /** Row, text and spans in one transaction; spans are replaced, never merged. */
  abstract saveContent(
    documentId: string,
    bytes: StoredBytes,
    content: ExtractedContent,
    attempts: number,
    now: Date,
  ): Promise<void>;
  abstract markRejected(documentId: string, reason: string, now: Date): Promise<void>;
  /** Open opportunities in the scope linking this document (their extraction may now read it). */
  abstract openNoticesLinking(
    documentId: string,
    now: Date,
    scope: DocumentReadScope,
  ): Promise<string[]>;
  abstract notify(
    userId: string,
    organizationId: string,
    type: string,
    payload: JsonObject,
  ): Promise<void>;
  /** The notice a vendor filed this document under (uploads are linked to exactly one). */
  abstract linkedNotice(documentId: string): Promise<string | null>;
}

/** documents.id is a UUID; anything else cannot name a row and must not reach the query. */
const documentIdSchema = z.uuid();

/** Whether a notice is in the reading scope: a focus notice, or a tender someone asked about. */
export function inReadScope(db: Database, scope: DocumentReadScope): SQL {
  const conditions = [
    scope.members === null ? undefined : arrayOverlaps(notices.countries, [...scope.members]),
    scope.requested
      ? exists(
          db
            .select({ noticeId: analysisRequests.noticeId })
            .from(analysisRequests)
            .where(eq(analysisRequests.noticeId, notices.id)),
        )
      : undefined,
  ].filter((condition) => condition !== undefined);
  return or(...conditions) ?? sql`false`;
}
/** Rows per span insert: 11 parameters each stays far below PostgreSQL's 65 535. */
const SPAN_CHUNK = 1000;

@Injectable()
export class DrizzleDocumentStore extends DocumentStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async load(documentId: string): Promise<StoredDocument | null> {
    if (!documentIdSchema.safeParse(documentId).success) {
      return null;
    }
    const [row] = await this.db
      .select({
        id: documents.id,
        origin: documents.origin,
        url: documents.url,
        status: documents.status,
        attempts: documents.attempts,
        ownerOrganizationId: documents.ownerOrganizationId,
        sourceKey: documents.sourceKey,
        uploadedByUserId: documents.uploadedByUserId,
        contentType: documents.contentType,
        sizeBytes: documents.sizeBytes,
        filename: documents.filename,
      })
      .from(documents)
      .where(eq(documents.id, documentId));
    return row ?? null;
  }

  async recordFailure(documentId: string, failure: AttemptFailure): Promise<void> {
    await this.db
      .update(documents)
      .set({
        status: failure.status,
        attempts: failure.attempts,
        lastAttemptAt: failure.lastAttemptAt,
        nextAttemptAt: failure.nextAttemptAt,
        lastError: failure.lastError,
        httpStatus: failure.httpStatus,
      })
      .where(eq(documents.id, documentId));
  }

  async saveContent(
    documentId: string,
    bytes: StoredBytes,
    content: ExtractedContent,
    attempts: number,
    now: Date,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(documents)
        .set({
          status: content.status,
          sha256: bytes.sha256,
          storageKey: bytes.storageKey,
          sizeBytes: bytes.sizeBytes,
          contentType: bytes.contentType,
          httpStatus: bytes.httpStatus,
          ...(bytes.filename === null ? {} : { filename: bytes.filename }),
          format: content.format,
          pageCount: content.pageCount,
          hasTextLayer: content.hasTextLayer,
          textChars: content.text.length,
          attempts,
          lastAttemptAt: now,
          nextAttemptAt: null,
          lastError: content.problem,
          fetchedAt: now,
        })
        .where(eq(documents.id, documentId));
      if (content.text === '') {
        await tx.delete(documentTexts).where(eq(documentTexts.documentId, documentId));
      } else {
        // A parser's text replaces whatever stood there, a transcription included.
        const row = {
          text: content.text,
          truncated: content.truncated,
          extractedAt: now,
          ...EXTRACTED_TEXT,
        };
        await tx
          .insert(documentTexts)
          .values({ documentId, ...row })
          .onConflictDoUpdate({ target: documentTexts.documentId, set: row });
      }
      await tx.delete(documentSpans).where(eq(documentSpans.documentId, documentId));
      for (let start = 0; start < content.spans.length; start += SPAN_CHUNK) {
        await tx.insert(documentSpans).values(
          content.spans.slice(start, start + SPAN_CHUNK).map((span) => ({
            documentId,
            spanId: span.spanId,
            page: span.page,
            ordinal: span.ordinal,
            text: span.text,
            x0: span.x0,
            top: span.top,
            x1: span.x1,
            bottom: span.bottom,
            pageWidth: span.pageWidth,
            pageHeight: span.pageHeight,
          })),
        );
      }
    });
  }

  async markRejected(documentId: string, reason: string, now: Date): Promise<void> {
    await this.db
      .update(documents)
      .set({
        status: 'rejected',
        lastError: reason.slice(0, 1000),
        lastAttemptAt: now,
        nextAttemptAt: null,
      })
      .where(eq(documents.id, documentId));
  }

  async openNoticesLinking(
    documentId: string,
    now: Date,
    scope: DocumentReadScope,
  ): Promise<string[]> {
    const rows = await this.db
      .select({ id: notices.id })
      .from(noticeDocuments)
      .innerJoin(notices, eq(notices.id, noticeDocuments.noticeId))
      .where(
        and(
          eq(noticeDocuments.documentId, documentId),
          isOpenOpportunity(now),
          inReadScope(this.db, scope),
        ),
      );
    return rows.map((row) => row.id);
  }

  async notify(
    userId: string,
    organizationId: string,
    type: string,
    payload: JsonObject,
  ): Promise<void> {
    await this.db.insert(notifications).values({ userId, organizationId, type, payload });
  }

  async linkedNotice(documentId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ noticeId: noticeDocuments.noticeId })
      .from(noticeDocuments)
      .where(eq(noticeDocuments.documentId, documentId))
      .orderBy(noticeDocuments.discoveredAt)
      .limit(1);
    return row?.noticeId ?? null;
  }
}
