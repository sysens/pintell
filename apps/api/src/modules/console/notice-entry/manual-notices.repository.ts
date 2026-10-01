import { Injectable } from '@nestjs/common';
import type {
  CategorySource,
  ConsultingAudience,
  ConsultingSubcategory,
  NoticeProvenance,
  NoticeSource,
  TenderCategory,
} from '@pintell/contracts';
import {
  type DatabaseHandle,
  type DocumentLinkInput,
  type Executor,
  type RegisteredDocumentLinks,
  registerDocumentLinks,
} from '@pintell/db';
import { documents, noticeDocuments, notices, users } from '@pintell/db/schema';
import { and, asc, eq, inArray, like, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { recordColumns } from './manual-notice-record.js';
import type { ManualNoticeContent } from './manual-notice-row.js';

/** What a save needs to know about the stored row, read under a row lock. */
export interface ManualNoticeState {
  readonly id: string;
  readonly source: NoticeSource;
  readonly provenance: NoticeProvenance;
  readonly contentHash: string | null;
  readonly category: TenderCategory;
  readonly categorySource: CategorySource | null;
  readonly subcategory: ConsultingSubcategory | null;
  readonly consultingAudience: ConsultingAudience | null;
}

/** A document linked to a notice, as the edit form lists it. */
export interface LinkedDocumentRow {
  readonly id: string;
  readonly kind: (typeof documents.$inferSelect)['kind'];
  readonly origin: (typeof documents.$inferSelect)['origin'];
  readonly status: (typeof documents.$inferSelect)['status'];
  readonly title: string | null;
  readonly filename: string | null;
  readonly url: string | null;
  readonly sourceKey: string | null;
}

/** Operators' uploads carry this source key prefix (`console:<documentId>`). */
export const CONSOLE_UPLOAD_KEY_PREFIX = 'console:';

/**
 * The operator, when mirrored. One whose webhook has not landed yet is
 * recorded as unknown rather than failing the save on the foreign key.
 */
export function mirroredUser(userId: string) {
  return sql<string | null>`(select ${users.id} from ${users} where ${users.id} = ${userId})`;
}

const stateColumns = {
  id: notices.id,
  source: notices.source,
  provenance: notices.provenance,
  contentHash: notices.contentHash,
  category: notices.category,
  categorySource: notices.categorySource,
  subcategory: notices.subcategory,
  consultingAudience: notices.consultingAudience,
};

/** Writes of hand-entered notices, and the reads their edit form starts from. */
@Injectable()
export class ManualNoticesRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  async state(
    id: string,
    executor: Executor = this.database.db,
  ): Promise<ManualNoticeState | null> {
    const [row] = await executor
      .select(stateColumns)
      .from(notices)
      .where(eq(notices.id, id))
      .limit(1);
    return row ?? null;
  }

  /** Everything the edit form starts from. */
  async record(id: string) {
    const [row] = await this.database.db
      .select(recordColumns)
      .from(notices)
      .where(eq(notices.id, id))
      .limit(1);
    return row ?? null;
  }

  /** The stored row, locked for the read-compare-write of an edit. */
  async stateForUpdate(id: string, executor: Executor): Promise<ManualNoticeState | null> {
    const [row] = await executor
      .select(stateColumns)
      .from(notices)
      .where(eq(notices.id, id))
      .limit(1)
      .for('update');
    return row ?? null;
  }

  /** False when the id is already held (a concurrent save won the race). */
  async insert(
    row: {
      readonly id: string;
      readonly source: NoticeSource;
      readonly createdByUserId: string;
      readonly content: ManualNoticeContent;
    },
    executor: Executor,
  ): Promise<boolean> {
    const inserted = await executor
      .insert(notices)
      .values({
        ...row.content,
        id: row.id,
        source: row.source,
        provenance: 'manual',
        createdByUserId: mirroredUser(row.createdByUserId),
      })
      .onConflictDoNothing({ target: notices.id })
      .returning({ id: notices.id });
    return inserted.length > 0;
  }

  async update(
    id: string,
    source: NoticeSource,
    content: ManualNoticeContent,
    executor: Executor,
  ): Promise<void> {
    await executor
      .update(notices)
      .set({ ...content, source })
      .where(and(eq(notices.id, id), eq(notices.provenance, 'manual')));
  }

  /** The operator's links as public documents of the notice (`registerDocumentLinks`). */
  registerLinks(
    links: readonly DocumentLinkInput[],
    noticeId: string,
    executor: Executor,
  ): Promise<RegisteredDocumentLinks> {
    return registerDocumentLinks(executor, links, noticeId);
  }

  /** Operators' uploads linked to the notice: removed with it, since nothing else refers to them. */
  async uploadsOf(noticeId: string, executor: Executor): Promise<string[]> {
    const rows = await executor
      .select({ id: documents.id })
      .from(documents)
      .innerJoin(noticeDocuments, eq(noticeDocuments.documentId, documents.id))
      .where(
        and(
          eq(noticeDocuments.noticeId, noticeId),
          like(documents.sourceKey, `${CONSOLE_UPLOAD_KEY_PREFIX}%`),
        ),
      );
    return rows.map((row) => row.id);
  }

  /** Deletes a manual notice (links, requirements and scores go by cascade); false when none. */
  async remove(id: string, executor: Executor): Promise<boolean> {
    const removed = await executor
      .delete(notices)
      .where(and(eq(notices.id, id), eq(notices.provenance, 'manual')))
      .returning({ id: notices.id });
    return removed.length > 0;
  }

  async removeDocuments(ids: readonly string[], executor: Executor): Promise<void> {
    if (ids.length > 0) {
      await executor.delete(documents).where(inArray(documents.id, [...ids]));
    }
  }

  /** Every public document linked to the notice, oldest first. */
  linkedDocuments(noticeId: string): Promise<LinkedDocumentRow[]> {
    return this.database.db
      .select({
        id: documents.id,
        kind: noticeDocuments.kind,
        origin: documents.origin,
        status: documents.status,
        title: documents.title,
        filename: documents.filename,
        url: documents.url,
        sourceKey: documents.sourceKey,
      })
      .from(noticeDocuments)
      .innerJoin(documents, eq(documents.id, noticeDocuments.documentId))
      .where(
        and(eq(noticeDocuments.noticeId, noticeId), sql`${documents.ownerOrganizationId} is null`),
      )
      .orderBy(asc(documents.createdAt), asc(documents.id));
  }

  /** Unlinks one document; false when it was not linked to the notice. */
  async unlink(noticeId: string, documentId: string, executor: Executor): Promise<boolean> {
    const removed = await executor
      .delete(noticeDocuments)
      .where(
        and(eq(noticeDocuments.noticeId, noticeId), eq(noticeDocuments.documentId, documentId)),
      )
      .returning({ documentId: noticeDocuments.documentId });
    return removed.length > 0;
  }

  /** Whether the document is an operator's upload (and so goes when unlinked). */
  async isConsoleUpload(documentId: string, executor: Executor): Promise<boolean> {
    const [row] = await executor
      .select({ id: documents.id })
      .from(documents)
      .where(
        and(
          eq(documents.id, documentId),
          like(documents.sourceKey, `${CONSOLE_UPLOAD_KEY_PREFIX}%`),
        ),
      )
      .limit(1);
    return row !== undefined;
  }
}
