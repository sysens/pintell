import { Injectable } from '@nestjs/common';
import type { DocumentFormat, DocumentStatus, UploadKind } from '@pintell/contracts';
import type { DatabaseHandle, Executor } from '@pintell/db';
import { documents, noticeDocuments } from '@pintell/db/schema';
import { and, eq } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { CONSOLE_UPLOAD_KEY_PREFIX, mirroredUser } from './manual-notices.repository.js';

export interface NewConsoleUpload {
  readonly documentId: string;
  readonly noticeId: string;
  readonly userId: string;
  readonly kind: UploadKind;
  readonly filename: string;
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly format: DocumentFormat;
}

export interface ConsoleUpload {
  readonly id: string;
  readonly status: DocumentStatus;
  readonly sizeBytes: number | null;
  readonly contentType: string | null;
}

/** The source key of an operator's upload: its own id, so it never meets a bank's file key. */
export function consoleSourceKey(documentId: string): string {
  return `${CONSOLE_UPLOAD_KEY_PREFIX}${documentId}`;
}

/**
 * Rows of operators' uploads for the notices they entered. Such a file is a
 * public document of the notice with no URL to fetch again — the `captured`
 * origin, keyed by `console:<id>` — rather than an organization's private
 * upload: every member sees it, as they see the notice.
 */
@Injectable()
export class ConsoleUploadsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  /** The upload intent: a row awaiting its bytes, linked to the notice. */
  async create(input: NewConsoleUpload, executor: Executor): Promise<void> {
    await executor.insert(documents).values({
      id: input.documentId,
      kind: input.kind,
      origin: 'captured',
      sourceKey: consoleSourceKey(input.documentId),
      uploadedByUserId: mirroredUser(input.userId),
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

  /** The operator's upload linked to this notice, or null. */
  async find(documentId: string, noticeId: string): Promise<ConsoleUpload | null> {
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
          eq(documents.sourceKey, consoleSourceKey(documentId)),
          eq(noticeDocuments.noticeId, noticeId),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  /** `awaiting_upload` → `pending`, once; false when another request got there first. */
  async markPending(documentId: string, executor: Executor): Promise<boolean> {
    const updated = await executor
      .update(documents)
      .set({ status: 'pending' })
      .where(and(eq(documents.id, documentId), eq(documents.status, 'awaiting_upload')))
      .returning({ id: documents.id });
    return updated.length > 0;
  }

  /** The stored object is not what was declared: refused, with the reason for operators. */
  async markRejected(documentId: string, reason: string): Promise<void> {
    await this.database.db
      .update(documents)
      .set({ status: 'rejected', lastError: reason, lastAttemptAt: new Date() })
      .where(eq(documents.id, documentId));
  }
}
