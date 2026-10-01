import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { type Authz, uploadedDocumentTuples } from '@pintell/authz';
import type {
  CreateUploadBody,
  DocumentState,
  SubmitDocumentUrlBody,
  UploadTicket,
} from '@pintell/contracts';
import { urlKey } from '@pintell/documents/fetch';
import { type ObjectStore, uploadKey } from '@pintell/documents/storage';

import type { Principal } from '../../common/auth/principal.js';
import { AppError, notFound } from '../../common/errors/app-error.js';
import { AuditService, type ClientInfo } from '../../infrastructure/audit/audit.service.js';
import { InjectAuthz } from '../../infrastructure/authz/authz.tokens.js';
import { PermissionsService } from '../../infrastructure/authz/permissions.service.js';
import { JobsService } from '../../infrastructure/queue/jobs.service.js';
import { InjectObjectStore } from '../../infrastructure/storage/storage.module.js';
import { NoticeCatalogRepository } from '../catalog/notice-catalog.repository.js';
import { isUuid, organizationOf } from '../catalog/wire.js';
import { toDocumentState } from './document-state.mapper.js';
import { DocumentStatesRepository } from './document-states.repository.js';
import { acceptDocumentUrl, acceptUpload, refusalStatus } from './upload-rules.js';
import { UploadsRepository } from './uploads.repository.js';

/** Presigned PUTs live ten minutes: long enough for 25 MB on a slow line, short enough to be useless later. */
const UPLOAD_URL_TTL_SECONDS = 600;

/** Who is uploading and from where, for the audit row and the job's logs. */
export interface UploadActor {
  readonly principal: Principal;
  readonly requestId: string;
  readonly client: ClientInfo;
}

/**
 * Private vendor documents (L-21): browser → R2 with a presigned PUT that
 * binds size and type, then a completion call that verifies the object and
 * queues `process-upload`; or a link queued for the worker's SSRF-safe
 * fetcher. Each document is owned by the uploading organization in the table
 * and in Permify (`document:<id>#owner@organization:<org>`), written in the
 * same transaction as the row.
 */
@Injectable()
export class UploadsService {
  constructor(
    private readonly uploads: UploadsRepository,
    private readonly states: DocumentStatesRepository,
    private readonly catalog: NoticeCatalogRepository,
    @InjectObjectStore()
    private readonly store: Pick<ObjectStore, 'presignUpload' | 'verifyUpload' | 'deleteObject'>,
    @InjectAuthz() private readonly authz: Pick<Authz, 'writeRelationships'>,
    @Inject(PermissionsService) private readonly permissions: Pick<PermissionsService, 'check'>,
    @Inject(AuditService) private readonly audit: Pick<AuditService, 'record'>,
    @Inject(JobsService) private readonly jobs: Pick<JobsService, 'enqueue'>,
  ) {}

  async create(
    actor: UploadActor,
    noticeId: string,
    body: CreateUploadBody,
  ): Promise<UploadTicket> {
    const organizationId = organizationOf(actor.principal);
    const accepted = acceptUpload(body);
    await this.requireNotice(noticeId);
    const documentId = randomUUID();
    // Signing is local (no request to storage), so it runs before anything is written.
    const signed = await this.store.presignUpload({
      organizationId,
      documentId,
      contentType: body.contentType,
      contentLength: body.sizeBytes,
      expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
    });
    if (!signed.ok) {
      throw new AppError(signed.code, refusalStatus(signed.code));
    }
    await this.uploads.transaction(async (tx) => {
      await this.uploads.createFileUpload(
        {
          documentId,
          noticeId,
          organizationId,
          userId: actor.principal.userId,
          kind: body.kind,
          filename: accepted.filename,
          contentType: body.contentType,
          sizeBytes: body.sizeBytes,
          format: accepted.format,
        },
        tx,
      );
      await this.authz.writeRelationships(uploadedDocumentTuples(documentId, organizationId));
      await this.audit.record(
        {
          action: 'document.upload_create',
          targetType: 'document',
          targetId: documentId,
          actorUserId: actor.principal.userId,
          organizationId,
          metadata: {
            noticeId,
            kind: body.kind,
            contentType: body.contentType,
            sizeBytes: body.sizeBytes,
          },
          client: actor.client,
        },
        tx,
      );
    });
    return {
      documentId,
      uploadUrl: signed.upload.url,
      method: 'PUT',
      headers: { ...signed.upload.headers },
      expiresAt: signed.upload.expiresAt.toISOString(),
    };
  }

  /**
   * Confirms the bytes landed as declared, then queues processing. Safe to
   * repeat: a document already `pending` is queued again under the same
   * deduplication id, so a queue outage after the status change heals on retry.
   */
  async complete(actor: UploadActor, noticeId: string, documentId: string): Promise<DocumentState> {
    const organizationId = organizationOf(actor.principal);
    const upload = isUuid(documentId)
      ? await this.uploads.findOwnedUpload(documentId, noticeId, organizationId)
      : null;
    if (upload === null || !(await this.mayView(actor.principal, documentId))) {
      throw notFound();
    }
    if (upload.status === 'awaiting_upload') {
      await this.verify(organizationId, documentId, upload.sizeBytes, upload.contentType);
      await this.uploads.transaction(async (tx) => {
        // A concurrent completion may have moved it first; only the mover audits.
        if (await this.uploads.markPending(documentId, organizationId, tx)) {
          await this.audit.record(
            {
              action: 'document.upload_complete',
              targetType: 'document',
              targetId: documentId,
              actorUserId: actor.principal.userId,
              organizationId,
              metadata: { noticeId },
              client: actor.client,
            },
            tx,
          );
        }
      });
    }
    const state = await this.stateOf(documentId, organizationId);
    if (state.status === 'pending') {
      await this.jobs.enqueue(
        'harvest',
        'process-upload',
        { documentId, organizationId, noticeId },
        { requestId: actor.requestId },
      );
    }
    return state;
  }

  /** A link the vendor was sent; fetched by the worker, never by the API. */
  async submitUrl(
    actor: UploadActor,
    noticeId: string,
    body: SubmitDocumentUrlBody,
  ): Promise<DocumentState> {
    const organizationId = organizationOf(actor.principal);
    const url = acceptDocumentUrl(body.url);
    const urlHash = urlKey(url);
    if (urlHash === null) {
      throw new AppError('invalid', 400, undefined, {
        fields: [{ path: 'url', code: 'invalid_format' }],
      });
    }
    await this.requireNotice(noticeId);
    const { documentId } = await this.uploads.transaction(async (tx) => {
      const result = await this.uploads.createUrlUpload(
        {
          documentId: randomUUID(),
          noticeId,
          organizationId,
          userId: actor.principal.userId,
          kind: body.kind,
          url,
          urlHash,
        },
        tx,
      );
      if (result.created) {
        await this.authz.writeRelationships(
          uploadedDocumentTuples(result.documentId, organizationId),
        );
      }
      await this.audit.record(
        {
          action: 'document.url_submit',
          targetType: 'document',
          targetId: result.documentId,
          actorUserId: actor.principal.userId,
          organizationId,
          // The host only: the path of a shared-drive link can itself be a credential.
          metadata: { noticeId, kind: body.kind, host: new URL(url).host, reused: !result.created },
          client: actor.client,
        },
        tx,
      );
      return result;
    });
    const state = await this.stateOf(documentId, organizationId);
    if (state.status === 'pending') {
      await this.jobs.enqueue(
        'harvest',
        'fetch-document',
        { documentId },
        { requestId: actor.requestId },
      );
    }
    return state;
  }

  private async verify(
    organizationId: string,
    documentId: string,
    size: number | null,
    contentType: string | null,
  ): Promise<void> {
    if (size === null || contentType === null) {
      throw new AppError('upload_incomplete', 409);
    }
    const key = uploadKey(organizationId, documentId);
    const verification = await this.store.verifyUpload(key, { size, contentType });
    if (verification.ok) {
      return;
    }
    if (verification.reason === 'missing') {
      throw new AppError('upload_incomplete', 409);
    }
    // Bytes that are not what was signed are not kept under our name.
    await this.uploads.markRejected(
      documentId,
      organizationId,
      `document_rejected: ${verification.reason}`,
    );
    await this.store.deleteObject(key);
    throw new AppError('document_rejected', 422);
  }

  private mayView(principal: Principal, documentId: string): Promise<boolean> {
    return this.permissions.check({
      entity: { type: 'document', id: documentId },
      permission: 'view',
      subject: { type: 'user', id: principal.userId },
    });
  }

  private async requireNotice(noticeId: string): Promise<void> {
    if ((await this.catalog.findRef(noticeId)) === null) {
      throw notFound();
    }
  }

  private async stateOf(documentId: string, organizationId: string): Promise<DocumentState> {
    const record = await this.states.byId(documentId, organizationId);
    if (record === null) {
      throw notFound();
    }
    return toDocumentState(record);
  }
}
