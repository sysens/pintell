import { Injectable } from '@nestjs/common';
import type { DocumentFormat, DocumentStatus, UploadKind } from '@pintell/contracts';
import type { DatabaseHandle, Executor } from '@pintell/db';
import { documents, noticeDocuments, users } from '@pintell/db/schema';
import { and, eq, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

export interface NewFileUpload {
  readonly documentId: string;
  readonly noticeId: string;
  readonly organizationId: string;
  readonly userId: string;
  readonly kind: UploadKind;
  readonly filename: string;
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly format: DocumentFormat;
}

export interface NewUrlUpload {
  readonly documentId: string;
  readonly noticeId: string;
  readonly organizationId: string;
  readonly userId: string;
  readonly kind: UploadKind;
  readonly url: string;
  readonly urlHash: string;
}

export interface OwnedUpload {
  readonly id: string;
  readonly status: DocumentStatus;
  readonly sizeBytes: number | null;
  readonly contentType: string | null;
}

/**
 * The uploader, when mirrored. A user whose webhook has not landed yet is
 * recorded as unknown rather than failing the upload on the foreign key.
 */
export function uploader(userId: string) {
  return sql<string | null>`(select ${users.id} from ${users} where ${users.id} = ${userId})`;
}

/** Writes of the private-upload flow (L-21). Every row is owned by one organization. */
@Injectable()
export class UploadsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  /** The upload intent: an owned row awaiting its bytes, linked to the tender. */
  async createFileUpload(input: NewFileUpload, executor: Executor): Promise<void> {
    await executor.insert(documents).values({
      id: input.documentId,
      kind: input.kind,
      origin: 'uploaded',
      ownerOrganizationId: input.organizationId,
      uploadedByUserId: uploader(input.userId),
      status: 'awaiting_upload',
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      filename: input.filename,
      title: input.filename,
      format: input.format,
    });
    await executor.insert(noticeDocuments).values({
      noticeId: input.noticeId,
      documentId: input.documentId,
      kind: input.kind,
    });
  }

  /**
   * A submitted link as this organization's own row. The same organization
   * submitting the same URL again reuses its row (unique per owner and URL
   * hash); it never collides with, or reuses, the public mirrored row.
   */
  async createUrlUpload(
    input: NewUrlUpload,
    executor: Executor,
  ): Promise<{ readonly documentId: string; readonly created: boolean }> {
    const inserted = await executor
      .insert(documents)
      .values({
        id: input.documentId,
        url: input.url,
        urlHash: input.urlHash,
        kind: input.kind,
        origin: 'uploaded',
        ownerOrganizationId: input.organizationId,
        uploadedByUserId: uploader(input.userId),
        status: 'pending',
      })
      .onConflictDoNothing({
        target: [documents.ownerOrganizationId, documents.urlHash],
        where: sql`${documents.ownerOrganizationId} is not null`,
      })
      .returning({ id: documents.id });
    const [created] = inserted;
    let documentId = created?.id;
    if (documentId === undefined) {
      const [existing] = await executor
        .select({ id: documents.id })
        .from(documents)
        .where(
          and(
            eq(documents.ownerOrganizationId, input.organizationId),
            eq(documents.urlHash, input.urlHash),
          ),
        )
        .limit(1);
      if (existing === undefined) {
        throw new Error('A conflicting upload row vanished inside its transaction');
      }
      documentId = existing.id;
    }
    await executor
      .insert(noticeDocuments)
      .values({ noticeId: input.noticeId, documentId, kind: input.kind })
      .onConflictDoNothing();
    return { documentId, created: created !== undefined };
  }

  /** The organization's upload linked to this notice, or null (another owner's is never found). */
  async findOwnedUpload(
    documentId: string,
    noticeId: string,
    organizationId: string,
  ): Promise<OwnedUpload | null> {
    const [row] = await this.database.db
      .select({
        id: documents.id,
        status: documents.status,
        sizeBytes: documents.sizeBytes,
        contentType: documents.contentType,
      })
      .from(documents)
      .innerJoin(noticeDocuments, eq(noticeDocuments.documentId, documents.id))
      .where(
        and(
          eq(documents.id, documentId),
          eq(documents.ownerOrganizationId, organizationId),
          eq(documents.origin, 'uploaded'),
          eq(noticeDocuments.noticeId, noticeId),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  /** `awaiting_upload` → `pending`, once; false when another request got there first. */
  async markPending(
    documentId: string,
    organizationId: string,
    executor: Executor,
  ): Promise<boolean> {
    const updated = await executor
      .update(documents)
      .set({ status: 'pending' })
      .where(
        and(
          eq(documents.id, documentId),
          eq(documents.ownerOrganizationId, organizationId),
          eq(documents.status, 'awaiting_upload'),
        ),
      )
      .returning({ id: documents.id });
    return updated.length > 0;
  }

  /** The stored object is not what was declared: refused, with the reason for operators. */
  async markRejected(documentId: string, organizationId: string, reason: string): Promise<void> {
    await this.database.db
      .update(documents)
      .set({ status: 'rejected', lastError: reason, lastAttemptAt: new Date() })
      .where(and(eq(documents.id, documentId), eq(documents.ownerOrganizationId, organizationId)));
  }
}
