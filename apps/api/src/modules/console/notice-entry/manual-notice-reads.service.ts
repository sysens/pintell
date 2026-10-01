import { Inject, Injectable } from '@nestjs/common';
import {
  bankNumberOfNoticeId,
  isManualNoticeId,
  isSyncedSource,
  type ManualNoticeDocument,
  type ManualNoticeDuplicatesQuery,
  type ManualNoticeDuplicatesResponse,
  type ManualNoticeRecord,
  noticeIdForBankNumber,
  noticeIdSchema,
} from '@pintell/contracts';

import { notFound } from '../../../common/errors/app-error.js';
import { toConsoleNotice } from '../content/notice-rows.js';
import { conflict } from '../shared/errors.js';
import { safeHttpUrl } from '../shared/sql.js';
import { recordFields } from './manual-notice-record.js';
import {
  CONSOLE_UPLOAD_KEY_PREFIX,
  type LinkedDocumentRow,
  ManualNoticesRepository,
} from './manual-notices.repository.js';
import { type DuplicateProbe, NoticeDuplicatesRepository } from './notice-duplicates.repository.js';

/** Shorter titles match too much to be a warning worth reading. */
const MIN_TITLE_CHARS = 5;

/** What to look for, from what the operator has typed so far. */
export function duplicateProbe(query: ManualNoticeDuplicatesQuery): {
  readonly probe: DuplicateProbe;
  readonly candidateId: string | null;
} {
  const number = query.number ?? null;
  const candidateId =
    number !== null && query.source !== undefined && isSyncedSource(query.source)
      ? noticeIdForBankNumber(query.source, number)
      : null;
  // The number as typed may itself be a stored id (`ADB-CSRN-120545` under another funder).
  const typed = number === null ? null : noticeIdSchema.safeParse(number.toUpperCase());
  const ids = [candidateId, typed?.success === true ? typed.data : null].filter(
    (id): id is string => id !== null,
  );
  const title = query.q !== undefined && query.q.length >= MIN_TITLE_CHARS ? query.q : null;
  return {
    probe: { ids: [...new Set(ids)], reference: number, title, excludeId: query.excludeId ?? null },
    candidateId,
  };
}

function toDocument(row: LinkedDocumentRow): ManualNoticeDocument {
  return {
    id: row.id,
    kind: row.kind,
    origin: row.origin,
    status: row.status,
    title: row.title,
    filename: row.filename,
    url: safeHttpUrl(row.url),
    uploadedHere: row.sourceKey?.startsWith(CONSOLE_UPLOAD_KEY_PREFIX) === true,
  };
}

/** The console form's reads: the duplicate check while typing, and a notice to edit. */
@Injectable()
export class ManualNoticeReadsService {
  constructor(
    @Inject(ManualNoticesRepository)
    private readonly notices: Pick<ManualNoticesRepository, 'record' | 'linkedDocuments'>,
    @Inject(NoticeDuplicatesRepository)
    private readonly duplicatesStore: Pick<NoticeDuplicatesRepository, 'find'>,
  ) {}

  async duplicates(
    query: ManualNoticeDuplicatesQuery,
    now: Date = new Date(),
  ): Promise<ManualNoticeDuplicatesResponse> {
    const { probe, candidateId } = duplicateProbe(query);
    const rows = await this.duplicatesStore.find(probe);
    return {
      candidateId,
      matches: rows
        .filter((row) => row.matchedOn.length > 0)
        .map((row) => ({
          notice: toConsoleNotice(row.notice, now),
          matchedOn: [...row.matchedOn],
        })),
    };
  }

  async record(id: string): Promise<ManualNoticeRecord> {
    const row = await this.notices.record(id);
    if (row === null) {
      throw notFound('The notice does not exist.');
    }
    if (row.provenance !== 'manual') {
      throw conflict('Only notices entered in the console can be edited here.');
    }
    const fields = recordFields(row);
    if (fields === null) {
      throw conflict('The stored notice names no country; it cannot be edited here.');
    }
    const documents = await this.notices.linkedDocuments(id);
    return {
      id,
      provenance: row.provenance,
      bankNoticeNumber:
        isManualNoticeId(id) || !isSyncedSource(row.source)
          ? null
          : bankNumberOfNoticeId(row.source, id),
      categorySource: row.categorySource,
      fields,
      documents: documents.map(toDocument),
      createdBy:
        row.createdByUserId === null ? null : { id: row.createdByUserId, name: row.createdByName },
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
