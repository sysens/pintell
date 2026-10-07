import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import {
  type CreateEvidenceBody,
  ensureError,
  type EvidenceDocument,
  type EvidenceFile,
  type EvidenceList,
  type EvidenceUploadTicket,
  evidenceTypeSchema,
} from '@pintell/contracts';
import { evidenceKey, type ObjectStore } from '@pintell/documents/storage';
import { InjectPinoLogger } from 'nestjs-pino';

import type { Principal } from '../../common/auth/principal.js';
import { AppError, notFound } from '../../common/errors/app-error.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import { AuditService, type ClientInfo } from '../../infrastructure/audit/audit.service.js';
import { JobsService } from '../../infrastructure/queue/jobs.service.js';
import { InjectObjectStore } from '../../infrastructure/storage/storage.module.js';
import { EvidenceRepository, type EvidenceRow } from './evidence.repository.js';

const UPLOAD_TTL_SECONDS = 600;
/** An upload never completed within this is abandoned: its ticket expired long ago. */
const ABANDONED_AFTER_MS = 60 * 60 * 1000;
/**
 * What one organization may keep: generous for a firm's contracts, statements
 * and certificates, and a ceiling on what an account could make us store.
 */
export const MAX_EVIDENCE_DOCUMENTS = 300;
export const MAX_EVIDENCE_BYTES_TOTAL = 2 * 1024 * 1024 * 1024;
const DOWNLOAD_TTL_SECONDS = 300;

export type EvidenceStore = Pick<
  EvidenceRepository,
  'list' | 'find' | 'create' | 'markStored' | 'remove' | 'usage' | 'dropAbandoned'
>;
export type EvidenceObjects = Pick<
  ObjectStore,
  'presignObjectUpload' | 'verifyUpload' | 'presignDownload' | 'deleteObject'
>;

function toView(row: EvidenceRow): EvidenceDocument {
  return {
    id: row.id,
    evidenceType: evidenceTypeSchema.catch('other').parse(row.evidenceType),
    label: row.label,
    filename: row.filename,
    contentType: row.contentType,
    sizeBytes: row.sizeBytes,
    status: row.status === 'stored' ? 'stored' : 'awaiting_upload',
    issuedOn: row.issuedOn,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * The evidence store of M3 Notes §2: the documents a firm's facts point at.
 * Bytes go straight from the browser to object storage under a key that names
 * the organization; a document backs a fact only once the upload is verified.
 */
@Injectable()
export class EvidenceService {
  constructor(
    @Inject(EvidenceRepository) private readonly store: EvidenceStore,
    @InjectObjectStore() private readonly objects: EvidenceObjects,
    @Inject(AuditService) private readonly audit: Pick<AuditService, 'record'>,
    @Inject(JobsService) private readonly jobs: Pick<JobsService, 'enqueue'>,
    @InjectPinoLogger(EvidenceService.name) private readonly logger: LogSink,
  ) {}

  async list(organizationId: string): Promise<EvidenceList> {
    return { items: (await this.store.list(organizationId)).map(toView) };
  }

  async create(
    principal: Principal,
    organizationId: string,
    body: CreateEvidenceBody,
    client: ClientInfo,
    now = new Date(),
  ): Promise<EvidenceUploadTicket> {
    await this.#dropAbandoned(organizationId, now);
    const usage = await this.store.usage(organizationId);
    if (
      usage.documents >= MAX_EVIDENCE_DOCUMENTS ||
      usage.bytes + body.sizeBytes > MAX_EVIDENCE_BYTES_TOTAL
    ) {
      throw new AppError(
        'quota_exhausted',
        429,
        'The organization keeps as many documents as allowed.',
      );
    }
    const id = randomUUID();
    const upload = await this.objects.presignObjectUpload({
      key: evidenceKey(organizationId, id),
      contentType: body.contentType,
      contentLength: body.sizeBytes,
      expiresInSeconds: UPLOAD_TTL_SECONDS,
    });
    await this.store.create({
      id,
      organizationId,
      evidenceType: body.evidenceType,
      label: body.label === undefined || body.label === '' ? null : body.label,
      filename: body.filename,
      contentType: body.contentType,
      sizeBytes: body.sizeBytes,
      issuedOn: body.issuedOn ?? null,
      uploadedByUserId: principal.userId,
    });
    await this.audit.record({
      action: 'evidence.upload',
      targetType: 'evidence_document',
      targetId: id,
      actorUserId: principal.userId,
      organizationId,
      metadata: { evidenceType: body.evidenceType, sizeBytes: body.sizeBytes },
      client,
    });
    return {
      documentId: id,
      uploadUrl: upload.url,
      method: 'PUT',
      headers: { ...upload.headers },
      expiresAt: upload.expiresAt.toISOString(),
    };
  }

  /** The browser's PUT landed with the declared size and type: the document now counts. */
  async complete(organizationId: string, id: string, now = new Date()): Promise<EvidenceDocument> {
    const row = await this.#owned(organizationId, id);
    const verification = await this.objects.verifyUpload(evidenceKey(organizationId, id), {
      size: row.sizeBytes,
      contentType: row.contentType,
    });
    if (!verification.ok) {
      throw new AppError('upload_incomplete', 409, `The upload is ${verification.reason}.`);
    }
    const stored = await this.store.markStored(organizationId, id, now);
    if (stored === null) {
      throw notFound();
    }
    await this.#recompute(organizationId);
    return toView(stored);
  }

  async file(organizationId: string, id: string, now = new Date()): Promise<EvidenceFile> {
    const row = await this.#owned(organizationId, id);
    if (row.status !== 'stored') {
      throw new AppError('upload_incomplete', 409, 'The document has not been uploaded yet.');
    }
    const url = await this.objects.presignDownload(evidenceKey(organizationId, id), {
      filename: row.filename,
      contentType: row.contentType,
      expiresInSeconds: DOWNLOAD_TTL_SECONDS,
    });
    return { url, expiresAt: new Date(now.getTime() + DOWNLOAD_TTL_SECONDS * 1000).toISOString() };
  }

  /** Removes the file, the row and every link to it; facts it proved become claims again. */
  async remove(
    principal: Principal,
    organizationId: string,
    id: string,
    client: ClientInfo,
  ): Promise<void> {
    await this.#owned(organizationId, id);
    if (!(await this.store.remove(organizationId, id))) {
      throw notFound();
    }
    // The row is gone and every fact unlinked: record that before touching storage,
    // so a storage outage cannot leave the deletion unaudited.
    await this.audit.record({
      action: 'evidence.delete',
      targetType: 'evidence_document',
      targetId: id,
      actorUserId: principal.userId,
      organizationId,
      client,
    });
    await this.#deleteObject(organizationId, id);
    await this.#recompute(organizationId);
  }

  /** Bytes nobody can reach any more; a failed delete is logged, never surfaced. */
  async #deleteObject(organizationId: string, id: string): Promise<void> {
    try {
      await this.objects.deleteObject(evidenceKey(organizationId, id));
    } catch (error) {
      this.logger.warn(
        { err: ensureError(error), organizationId, documentId: id },
        'evidence object not deleted; the row is gone',
      );
    }
  }

  async #dropAbandoned(organizationId: string, now: Date): Promise<void> {
    const dropped = await this.store.dropAbandoned(
      organizationId,
      new Date(now.getTime() - ABANDONED_AFTER_MS),
    );
    for (const id of dropped) {
      await this.#deleteObject(organizationId, id);
    }
  }

  async #owned(organizationId: string, id: string): Promise<EvidenceRow> {
    const row = await this.store.find(organizationId, id);
    if (row === null) {
      throw notFound();
    }
    return row;
  }

  /**
   * Cached scores read verification too. The upload or deletion has committed,
   * so a queue outage is logged rather than failing it; the assessment is
   * recomputed on read anyway, and the next profile save requeues the scores.
   */
  async #recompute(organizationId: string): Promise<void> {
    try {
      await this.jobs.enqueue('maintenance', 'recompute-scores', { organizationId });
    } catch (error) {
      this.logger.warn(
        { err: ensureError(error), organizationId },
        'score recomputation not queued after an evidence change',
      );
    }
  }
}
