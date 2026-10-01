import { Injectable } from '@nestjs/common';
import type { ChunkSourceType } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { chunks, documents, documentTexts, notices } from '@pintell/db/schema';
import { and, eq } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { ownedBy } from '../compliance/requirements.repository.js';

export interface ChunkRow {
  readonly id: string;
  readonly sourceType: ChunkSourceType;
  readonly noticeId: string | null;
  readonly documentId: string | null;
  readonly charStart: number;
  readonly charEnd: number;
}

export interface SourceText {
  readonly title: string | null;
  /** Notice body markup, or a document's extracted plain text. */
  readonly text: string;
  readonly html: boolean;
}

/** One indexed passage and the source text its offsets index — each only if the reader may see it. */
@Injectable()
export class SearchSourceRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async chunk(chunkId: string, organizationId: string): Promise<ChunkRow | null> {
    const [row] = await this.database.db
      .select({
        id: chunks.id,
        sourceType: chunks.sourceType,
        noticeId: chunks.noticeId,
        documentId: chunks.documentId,
        charStart: chunks.charStart,
        charEnd: chunks.charEnd,
      })
      .from(chunks)
      .where(and(eq(chunks.id, chunkId), ownedBy(chunks.ownerOrganizationId, organizationId)))
      .limit(1);
    return row ?? null;
  }

  async noticeBody(noticeId: string): Promise<SourceText | null> {
    const [row] = await this.database.db
      .select({ title: notices.title, projectName: notices.projectName, body: notices.bodyHtml })
      .from(notices)
      .where(eq(notices.id, noticeId))
      .limit(1);
    return row === undefined
      ? null
      : { title: row.title ?? row.projectName, text: row.body ?? '', html: true };
  }

  async documentText(documentId: string, organizationId: string): Promise<SourceText | null> {
    const [row] = await this.database.db
      .select({ title: documents.title, filename: documents.filename, text: documentTexts.text })
      .from(documents)
      .innerJoin(documentTexts, eq(documentTexts.documentId, documents.id))
      .where(
        and(eq(documents.id, documentId), ownedBy(documents.ownerOrganizationId, organizationId)),
      )
      .limit(1);
    return row === undefined
      ? null
      : { title: row.title ?? row.filename, text: row.text, html: false };
  }
}
