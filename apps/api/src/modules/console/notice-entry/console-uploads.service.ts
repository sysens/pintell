import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import {
  type CreateUploadBody,
  type DocumentState,
  ensureError,
  type UploadTicket,
} from '@pintell/contracts';
import { consoleUploadKey, type ObjectStore } from '@pintell/documents/storage';
import { InjectPinoLogger } from 'nestjs-pino';

import { AppError, notFound } from '../../../common/errors/app-error.js';
import type { LogSink } from '../../../common/logging/log-sink.js';
import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { CacheService } from '../../../infrastructure/cache/cache.service.js';
import { JobsService } from '../../../infrastructure/queue/jobs.service.js';
import { InjectObjectStore } from '../../../infrastructure/storage/storage.module.js';
import { toDocumentState } from '../../documents/document-state.mapper.js';
import { DocumentStatesRepository } from '../../documents/document-states.repository.js';
import { acceptUpload, OPERATOR_UPLOAD_POLICY } from '../../documents/upload-rules.js';
import { auditEntry, type ConsoleActor } from '../shared/actor.js';
import { conflict } from '../shared/errors.js';
import { ConsoleUploadsRepository } from './console-uploads.repository.js';
import { ManualNoticesRepository } from './manual-notices.repository.js';

/** Long enough for 60 MB on a slow line, useless soon after. */
const UPLOAD_URL_TTL_SECONDS = 1800;

/**
 * Deletes the stored bytes of operators' uploads that are gone from the
 * database. Storage is outside the transaction, so a failure is logged with
 * the key and left for an operator to clear, never thrown: the rows are
 * already deleted, and the bytes alone are unreachable.
 */
@Injectable()
export class ConsoleUploadsCleaner {
  constructor(
    @InjectObjectStore() private readonly objects: Pick<ObjectStore, 'deleteObject'>,
    @InjectPinoLogger(ConsoleUploadsCleaner.name) private readonly logger: LogSink,
  ) {}

  async discard(documentIds: readonly string[]): Promise<void> {
    for (const documentId of documentIds) {
      const key = consoleUploadKey(documentId);
      try {
        await this.objects.deleteObject(key);
      } catch (caught) {
        this.logger.warn({ err: ensureError(caught), key }, 'upload bytes could not be deleted');
      }
    }
  }
}

/**
 * Files an operator uploads for a notice they entered: the vendor upload
 * pipeline (presigned PUT bound to size and type, a completion call that
 * verifies the object, then `process-upload` in the worker), but stored as
 * public documents of the notice rather than an organization's private copy.
 */
@Injectable()
export class ConsoleUploadsService {
  constructor(
    @Inject(ConsoleUploadsRepository)
    private readonly uploads: Pick<
      ConsoleUploadsRepository,
      'transaction' | 'create' | 'find' | 'markPending' | 'markRejected'
    >,
    @Inject(ManualNoticesRepository)
    private readonly notices: Pick<
      ManualNoticesRepository,
      'state' | 'unlink' | 'isConsoleUpload' | 'removeDocuments'
    >,
    @Inject(DocumentStatesRepository)
    private readonly states: Pick<DocumentStatesRepository, 'byIdAnyOwner'>,
    @InjectObjectStore()
    private readonly objects: Pick<
      ObjectStore,
      'presignObjectUpload' | 'verifyUpload' | 'deleteObject'
    >,
    @Inject(ConsoleUploadsCleaner) private readonly cleaner: Pick<ConsoleUploadsCleaner, 'discard'>,
    @Inject(AuditService) private readonly audit: Pick<AuditService, 'record'>,
    @Inject(JobsService) private readonly jobs: Pick<JobsService, 'enqueue'>,
    @Inject(CacheService) private readonly cache: Pick<CacheService, 'invalidateTags'>,
  ) {}

  async ticket(
    noticeId: string,
    body: CreateUploadBody,
    actor: ConsoleActor,
  ): Promise<UploadTicket> {
    const accepted = acceptUpload(body, OPERATOR_UPLOAD_POLICY);
    await this.requireManual(noticeId);
    const documentId = randomUUID();
    const upload = await this.objects.presignObjectUpload({
      key: consoleUploadKey(documentId),
      contentType: body.contentType,
      contentLength: body.sizeBytes,
      expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
    });
    await this.uploads.transaction(async (tx) => {
      await this.uploads.create(
        {
          documentId,
          noticeId,
          userId: actor.userId,
          kind: body.kind,
          filename: accepted.filename,
          contentType: body.contentType,
          sizeBytes: body.sizeBytes,
          format: accepted.format,
        },
        tx,
      );
      await this.audit.record(
        auditEntry(actor, {
          action: 'notice.upload_create',
          targetType: 'document',
          targetId: documentId,
          metadata: {
            noticeId,
            kind: body.kind,
            contentType: body.contentType,
            sizeBytes: body.sizeBytes,
          },
        }),
        tx,
      );
    });
    return {
      documentId,
      uploadUrl: upload.url,
      method: 'PUT',
      headers: { ...upload.headers },
      expiresAt: upload.expiresAt.toISOString(),
    };
  }

  /**
   * Confirms the bytes landed as declared, then queues processing. Safe to
   * repeat: a document already `pending` is queued again under the same
   * deduplication id, so a queue outage after the status change heals on retry.
   */
  async complete(
    noticeId: string,
    documentId: string,
    actor: ConsoleActor,
  ): Promise<DocumentState> {
    await this.requireManual(noticeId);
    const upload = await this.uploads.find(documentId, noticeId);
    if (upload === null) {
      throw notFound();
    }
    if (upload.status === 'awaiting_upload') {
      await this.verify(documentId, upload.sizeBytes, upload.contentType);
      await this.uploads.transaction(async (tx) => {
        if (await this.uploads.markPending(documentId, tx)) {
          await this.audit.record(
            auditEntry(actor, {
              action: 'notice.upload_complete',
              targetType: 'document',
              targetId: documentId,
              metadata: { noticeId },
            }),
            tx,
          );
        }
      });
    }
    const record = await this.states.byIdAnyOwner(documentId);
    if (record === null) {
      throw notFound();
    }
    if (record.status === 'pending') {
      // No organization: an operator's public file (the worker reads it for everyone).
      await this.jobs.enqueue(
        'harvest',
        'process-upload',
        { documentId, noticeId },
        { requestId: actor.requestId },
      );
    }
    await this.cache.invalidateTags(['tenders']);
    return toDocumentState(record);
  }

  /** Unlinks a document from a manual notice; an operator's upload goes with its bytes. */
  async removeDocument(noticeId: string, documentId: string, actor: ConsoleActor): Promise<void> {
    await this.requireManual(noticeId);
    const removedUpload = await this.uploads.transaction(async (tx) => {
      if (!(await this.notices.unlink(noticeId, documentId, tx))) {
        throw notFound();
      }
      const upload = await this.notices.isConsoleUpload(documentId, tx);
      if (upload) {
        await this.notices.removeDocuments([documentId], tx);
      }
      await this.audit.record(
        auditEntry(actor, {
          action: 'notice.document_remove',
          targetType: 'document',
          targetId: documentId,
          metadata: { noticeId, upload },
        }),
        tx,
      );
      return upload;
    });
    if (removedUpload) {
      await this.cleaner.discard([documentId]);
    }
    await this.cache.invalidateTags(['tenders']);
  }

  private async verify(
    documentId: string,
    size: number | null,
    contentType: string | null,
  ): Promise<void> {
    if (size === null || contentType === null) {
      throw new AppError('upload_incomplete', 409);
    }
    const key = consoleUploadKey(documentId);
    const verification = await this.objects.verifyUpload(key, { size, contentType });
    if (verification.ok) {
      return;
    }
    if (verification.reason === 'missing') {
      throw new AppError('upload_incomplete', 409);
    }
    // Bytes that are not what was signed are not kept under our name.
    await this.uploads.markRejected(documentId, `document_rejected: ${verification.reason}`);
    await this.objects.deleteObject(key);
    throw new AppError('document_rejected', 422);
  }

  private async requireManual(noticeId: string): Promise<void> {
    const state = await this.notices.state(noticeId);
    if (state === null) {
      throw notFound('The notice does not exist.');
    }
    if (state.provenance !== 'manual') {
      throw conflict('Only notices entered in the console take files here.');
    }
  }
}
