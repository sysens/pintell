import { Injectable } from '@nestjs/common';
import type {
  DocumentFormat,
  DocumentKind,
  DocumentOrigin,
  DocumentStatus,
  ExtractionRunStatus,
  TextSource,
} from '@pintell/contracts';
import type { DatabaseHandle, Executor } from '@pintell/db';
import {
  documents,
  documentTexts,
  extractionRuns,
  noticeDocuments,
  notices,
  requirements,
} from '@pintell/db/schema';
import { and, asc, desc, eq, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

/** One document row with its latest extraction run (uploads are read one run per document). */
export interface DocumentStateRecord {
  readonly id: string;
  readonly kind: DocumentKind;
  readonly origin: DocumentOrigin;
  readonly ownerOrganizationId: string | null;
  readonly status: DocumentStatus;
  readonly filename: string | null;
  readonly title: string | null;
  readonly url: string | null;
  readonly format: DocumentFormat | null;
  readonly contentType: string | null;
  readonly storageKey: string | null;
  /** The IFI Aggregator's id for a mirrored public document (docs/MIRROR.md). */
  readonly ifiId: string | null;
  readonly sizeBytes: number | null;
  readonly pageCount: number | null;
  readonly textChars: number;
  readonly hasTextLayer: boolean | null;
  /** Where the stored text comes from (`document_texts.source`); null while there is none. */
  readonly textSource: TextSource | null;
  readonly attempts: number;
  readonly lastError: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly fetchedAt: Date | null;
  readonly runStatus: ExtractionRunStatus | null;
  readonly runFinishedAt: Date | null;
  readonly requirementsFound: number | null;
}

export interface NoticeContactRecord {
  readonly name: string | null;
  readonly organization: string | null;
  readonly email: string | null;
  readonly phone: string | null;
  readonly address: string | null;
  readonly website: string | null;
}

/**
 * The visibility rule in SQL: a mirrored document (no owner) or one of this
 * organization's own uploads. Every read in this module goes through it, so
 * another organization's upload is simply not found (404, never 403: its
 * existence is not disclosed either).
 */
export function visibleDocument(organizationId: string): SQL {
  return sql`(${documents.ownerOrganizationId} is null or ${documents.ownerOrganizationId} = ${organizationId})`;
}

@Injectable()
export class DocumentStatesRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  private select(
    executor: Executor,
    title: SQL<string | null> | typeof documents.title = documents.title,
  ) {
    const latestRun = executor
      .select({
        id: extractionRuns.id,
        status: extractionRuns.status,
        finishedAt: extractionRuns.finishedAt,
      })
      .from(extractionRuns)
      .where(eq(extractionRuns.documentId, documents.id))
      .orderBy(desc(extractionRuns.createdAt))
      .limit(1)
      .as('latest_run');
    return executor
      .select({
        id: documents.id,
        kind: documents.kind,
        origin: documents.origin,
        ownerOrganizationId: documents.ownerOrganizationId,
        status: documents.status,
        filename: documents.filename,
        title,
        url: documents.url,
        format: documents.format,
        contentType: documents.contentType,
        storageKey: documents.storageKey,
        ifiId: documents.ifiId,
        sizeBytes: documents.sizeBytes,
        pageCount: documents.pageCount,
        textChars: documents.textChars,
        hasTextLayer: documents.hasTextLayer,
        textSource: sql<TextSource | null>`(select ${documentTexts.source} from ${documentTexts} where ${documentTexts.documentId} = ${documents.id})`,
        attempts: documents.attempts,
        lastError: documents.lastError,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
        fetchedAt: documents.fetchedAt,
        runStatus: latestRun.status,
        runFinishedAt: latestRun.finishedAt,
        requirementsFound: sql<
          number | null
        >`(select count(*)::int from ${requirements} where ${requirements.runId} = ${latestRun.id} and ${requirements.grounding} = 'verified')`,
      })
      .from(documents)
      .leftJoinLateral(latestRun, sql`true`);
  }

  /**
   * Every document linked to the notice that the organization may see. A cited
   * page is named by the notice's own label for it (an ECEPP file's
   * `section — file`), since one page can be cited by several notices.
   */
  forNotice(noticeId: string, organizationId: string): Promise<DocumentStateRecord[]> {
    const title = sql<
      string | null
    >`coalesce(${documents.title}, case when ${documents.kind} = 'reference_link' then ${noticeDocuments.linkText} end)`;
    return this.select(this.database.db, title)
      .innerJoin(noticeDocuments, eq(noticeDocuments.documentId, documents.id))
      .where(and(eq(noticeDocuments.noticeId, noticeId), visibleDocument(organizationId)))
      .orderBy(asc(documents.createdAt), asc(documents.id));
  }

  /** One document by id, only if visible to the organization. Pass a UUID. */
  async byId(
    documentId: string,
    organizationId: string,
    executor: Executor = this.database.db,
  ): Promise<DocumentStateRecord | null> {
    const [row] = await this.select(executor)
      .where(and(eq(documents.id, documentId), visibleDocument(organizationId)))
      .limit(1);
    return row ?? null;
  }

  /**
   * Any document by id, whoever owns it — the operator path. The caller must
   * still check Permify `document#view` for an owned row.
   */
  async byIdAnyOwner(documentId: string): Promise<DocumentStateRecord | null> {
    const [row] = await this.select(this.database.db).where(eq(documents.id, documentId)).limit(1);
    return row ?? null;
  }

  /** Who to ask for the tender documents: the notice's own published contact. */
  async requestContact(noticeId: string): Promise<NoticeContactRecord | null> {
    const [row] = await this.database.db
      .select({
        name: notices.contactName,
        organization: notices.contactOrganization,
        email: notices.contactEmail,
        phone: notices.contactPhone,
        address: notices.contactAddress,
        website: notices.contactWebUrl,
      })
      .from(notices)
      .where(eq(notices.id, noticeId))
      .limit(1);
    return row ?? null;
  }
}
