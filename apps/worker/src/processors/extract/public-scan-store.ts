import { TRANSCRIPTION_LIMITS } from '@pintell/ai/transcription';
import { TRANSCRIPTION_QUEUED_PREFIX } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import {
  analysisRequests,
  documents,
  isOpenOpportunity,
  noticeDocuments,
  notices,
} from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { and, arrayOverlaps, asc, between, eq, exists, inArray, isNull, sql } from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';
import type { DocumentReadScope } from '../shared/focus.js';
import { kindOf } from './extraction-reads.js';
import type { LinkedFile, ScopeNotice } from './public-scan-rules.js';

/** Open notices weighed per sweep at most; the live set is a few dozen. */
const NOTICE_CAP = 500;

/** The rows the extraction sweep reads to choose public scans, and the mark it leaves on one. */
export abstract class PublicScanStore {
  /**
   * Open notices of the reading scope that link a public scan, soonest
   * deadline first, each with every public document it links.
   */
  abstract scopeNotices(now: Date, scope: DocumentReadScope): Promise<ScopeNotice[]>;
  /**
   * Marks a public scan queued for transcription (the API then shows it as
   * being read). False when the row is no scan to queue any more.
   */
  abstract markQueued(documentId: string, pages: number, now: Date): Promise<boolean>;
}

/** A public PDF with pages and no text layer, as short as a transcription reads. */
function publicScan() {
  return and(
    isNull(documents.ownerOrganizationId),
    eq(documents.status, 'no_text'),
    eq(documents.format, 'pdf'),
    eq(documents.hasTextLayer, false),
    between(documents.pageCount, 1, TRANSCRIPTION_LIMITS.maxDocumentPages),
  );
}

@Injectable()
export class DrizzlePublicScanStore extends PublicScanStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async scopeNotices(now: Date, scope: DocumentReadScope): Promise<ScopeNotice[]> {
    const { members } = scope;
    const open = await this.db
      .select({ noticeId: notices.id, deadlineAt: notices.deadlineAt })
      .from(notices)
      .where(
        and(
          isOpenOpportunity(now),
          members === null ? undefined : arrayOverlaps(notices.countries, [...members]),
          scope.requestedOnly
            ? exists(
                this.db
                  .select({ noticeId: analysisRequests.noticeId })
                  .from(analysisRequests)
                  .where(eq(analysisRequests.noticeId, notices.id)),
              )
            : undefined,
          exists(
            this.db
              .select({ id: noticeDocuments.documentId })
              .from(noticeDocuments)
              .innerJoin(documents, eq(documents.id, noticeDocuments.documentId))
              .where(and(eq(noticeDocuments.noticeId, notices.id), publicScan())),
          ),
        ),
      )
      .orderBy(sql`${notices.deadlineAt} asc nulls last`, asc(notices.id))
      .limit(NOTICE_CAP);
    if (open.length === 0) {
      return [];
    }
    const rows = await this.db
      .select({
        noticeId: noticeDocuments.noticeId,
        id: documents.id,
        linkKind: noticeDocuments.kind,
        documentKind: documents.kind,
        status: documents.status,
        textChars: documents.textChars,
        format: documents.format,
        hasTextLayer: documents.hasTextLayer,
        pageCount: documents.pageCount,
        stored: sql<boolean>`${documents.storageKey} is not null`,
        mirrored: sql<boolean>`${documents.ifiId} is not null`,
        lastError: documents.lastError,
        lastAttemptAt: documents.lastAttemptAt,
        nextAttemptAt: documents.nextAttemptAt,
      })
      .from(noticeDocuments)
      .innerJoin(documents, eq(documents.id, noticeDocuments.documentId))
      .where(
        and(
          inArray(
            noticeDocuments.noticeId,
            open.map((notice) => notice.noticeId),
          ),
          isNull(documents.ownerOrganizationId),
        ),
      );
    const files = new Map<string, LinkedFile[]>();
    for (const { noticeId, linkKind, documentKind, ...file } of rows) {
      const linked = files.get(noticeId) ?? [];
      linked.push({ ...file, kind: kindOf(linkKind, documentKind) });
      files.set(noticeId, linked);
    }
    return open.map((notice) => ({ ...notice, files: files.get(notice.noticeId) ?? [] }));
  }

  async markQueued(documentId: string, pages: number, now: Date): Promise<boolean> {
    const updated = await this.db
      .update(documents)
      .set({
        lastError: `${TRANSCRIPTION_QUEUED_PREFIX}a scan of ${String(pages)} pages`,
        lastAttemptAt: now,
        nextAttemptAt: null,
      })
      .where(and(eq(documents.id, documentId), publicScan()))
      .returning({ id: documents.id });
    return updated.length > 0;
  }
}
