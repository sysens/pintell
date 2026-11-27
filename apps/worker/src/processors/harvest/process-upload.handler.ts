import { createHash } from 'node:crypto';
import { buffer } from 'node:stream/consumers';

import type { ClaudeClient } from '@pintell/ai';
import { TRANSCRIPTION_LIMITS } from '@pintell/ai/transcription';
import type { ErrorCode } from '@pintell/contracts';
import { extractDocument } from '@pintell/documents/extract';
import { sniffFormat } from '@pintell/documents/fetch';
import { MAX_UPLOAD_BYTES, ObjectStore } from '@pintell/documents/storage';
import type { JobPayload } from '@pintell/jobs';
import type { Analytics } from '@pintell/server-kit';
import { Inject, Injectable } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import { ANALYTICS, CLAUDE_CLIENT, WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { notificationRow } from '../shared/notifications.js';
import { queuePrivateFollowUps } from '../shared/upload-follow-ups.js';
import {
  extractedContent,
  isTranscribableScan,
  queuedForTranscription,
} from './document-outcome.js';
import { DocumentStore, type StoredDocument } from './document-store.js';
import { PublicDocumentFollowUps } from './public-document-follow-ups.js';
import { type UploadOwner, uploadObjectKey, uploadOwner } from './upload-owner.js';

/** Why an upload was refused, as the contract's error code the client translates. */
export interface UploadRejection {
  readonly code: ErrorCode;
  readonly reason: string;
  /** The stored object is not what was declared and must not be kept. */
  readonly discard: boolean;
}

const VERIFICATION_REJECTIONS: Readonly<
  Record<'missing' | 'size_mismatch' | 'type_mismatch', UploadRejection>
> = {
  missing: { code: 'upload_incomplete', reason: 'no object at the upload key', discard: false },
  size_mismatch: {
    code: 'document_rejected',
    reason: 'stored size differs from the declared size',
    discard: true,
  },
  type_mismatch: {
    code: 'document_rejected',
    reason: 'stored type differs from the declared type',
    discard: true,
  },
};

/** Pure pre-flight on the row: what was declared must exist and be within the upload limits. */
export function declarationProblem(document: StoredDocument): UploadRejection | null {
  if (document.sizeBytes === null || document.contentType === null) {
    return { code: 'upload_incomplete', reason: 'no declared size or type', discard: false };
  }
  if (document.sizeBytes < 1 || document.sizeBytes > MAX_UPLOAD_BYTES) {
    return {
      code: 'document_too_large',
      reason: `declared size ${document.sizeBytes} out of range`,
      discard: true,
    };
  }
  return null;
}

/**
 * An upload has landed in R2 (L-21, R5): verify it against what the API
 * signed (size and type), sniff and extract it, store its text, then hand it
 * on. An organization's upload goes to private extraction and indexing for
 * that organization; an operator's file for a notice they entered is public
 * and goes where a fetched public document goes (`PublicDocumentFollowUps`).
 * An organization's scan, a PDF without a text layer, is not refused: it is
 * queued for transcription (`transcribe-document`), which gives it a text and
 * hands it on in turn.
 *
 * The object is never trusted before `verifyUpload`, and a document is only
 * ever processed for its owner: a job naming another organization, or an
 * operator's job for an organization's file, fails without retries (R6 — the
 * legacy system leaked uploads to every vendor).
 */
@Injectable()
export class ProcessUploadHandler {
  readonly #public: PublicDocumentFollowUps;

  constructor(
    private readonly store: DocumentStore,
    @Inject(ObjectStore)
    private readonly objects: Pick<
      ObjectStore,
      'verifyUpload' | 'getObjectStream' | 'deleteObject'
    >,
    private readonly jobs: JobProducer,
    private readonly clock: Clock,
    @Inject(ANALYTICS) private readonly analytics: Analytics,
    @Inject(WORKER_SETTINGS) settings: WorkerSettings,
    @Inject(CLAUDE_CLIENT) private readonly claude: ClaudeClient | null,
  ) {
    this.#public = new PublicDocumentFollowUps(store, jobs, settings, claude);
  }

  async handle(payload: JobPayload<'process-upload'>, context: JobContext): Promise<JobResult> {
    const document = await this.store.load(payload.documentId);
    if (document === null) {
      return { skipped: 'missing' };
    }
    const owner = uploadOwner(document, payload.organizationId);
    if (owner === null) {
      throw new UnrecoverableError(
        payload.organizationId === undefined
          ? `Document ${payload.documentId} is not an operator's upload.`
          : `Document ${payload.documentId} is not an upload of organization ${payload.organizationId}.`,
      );
    }
    if (document.status !== 'awaiting_upload' && document.status !== 'pending') {
      return { skipped: 'already_processed', status: document.status };
    }
    const key = uploadObjectKey(owner, document.id);
    const declared = declarationProblem(document);
    if (declared !== null || document.sizeBytes === null || document.contentType === null) {
      return this.#reject(document, payload, key, declared ?? VERIFICATION_REJECTIONS.missing, {
        owner,
        context,
      });
    }
    const verification = await this.objects.verifyUpload(key, {
      size: document.sizeBytes,
      contentType: document.contentType,
    });
    if (!verification.ok) {
      return this.#reject(document, payload, key, VERIFICATION_REJECTIONS[verification.reason], {
        owner,
        context,
      });
    }
    const object = await this.objects.getObjectStream(key);
    if (object === null) {
      return this.#reject(document, payload, key, VERIFICATION_REJECTIONS.missing, {
        owner,
        context,
      });
    }
    // Bounded: the size was just verified against a declaration the API
    // checked against MAX_UPLOAD_BYTES before signing the upload.
    const bytes = new Uint8Array(await buffer(object.body));
    const format = sniffFormat(bytes, document.contentType);
    if (format === null) {
      return this.#reject(
        document,
        payload,
        key,
        { code: 'unsupported_document', reason: 'no extractor reads this format', discard: false },
        { owner, context },
      );
    }
    // Measured before the parser takes the bytes over (they move, not copied).
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const sizeBytes = bytes.byteLength;
    const extracted = extractedContent(
      await extractDocument(bytes, {
        format,
        contentType: document.contentType,
        isolate: true,
        transfer: true,
      }),
    );
    // Paid model work is done for an organization on its own budget; an
    // operator's public scan has no such budget and stays unread.
    const scan =
      this.claude !== null &&
      owner.kind === 'organization' &&
      isTranscribableScan(extracted, TRANSCRIPTION_LIMITS.maxDocumentPages);
    const content = scan ? queuedForTranscription(extracted) : extracted;
    const now = this.clock.now();
    await this.store.saveContent(
      document.id,
      {
        sha256,
        storageKey: key,
        sizeBytes,
        contentType: document.contentType,
        httpStatus: null,
        filename: null,
      },
      content,
      document.attempts + 1,
      now,
    );
    let followUps: string[] = [];
    if (owner.kind === 'organization' && (scan || content.status === 'fetched')) {
      const upload = { ...payload, documentId: document.id, organizationId: owner.organizationId };
      if (scan) {
        await this.jobs.enqueue('extract', 'transcribe-document', upload, {
          requestId: context.requestId,
        });
        followUps = ['transcribe-document'];
      } else {
        followUps = await queuePrivateFollowUps(this.jobs, upload, context.requestId);
      }
    } else if (content.status === 'fetched') {
      followUps = await this.#public.queue(document.id, now, context);
    } else {
      await this.#notifyFailure(document, owner, payload, 'unsupported_document', now);
    }
    this.#capture(document, owner, 'upload_processed', { status: content.status, format });
    return { status: content.status, format, chars: content.text.length, followUps };
  }

  async #reject(
    document: StoredDocument,
    payload: JobPayload<'process-upload'>,
    key: string,
    rejection: UploadRejection,
    { owner, context }: { readonly owner: UploadOwner; readonly context: JobContext },
  ): Promise<JobResult> {
    const now = this.clock.now();
    await this.store.markRejected(document.id, `${rejection.code}: ${rejection.reason}`, now);
    if (rejection.discard) {
      // Bytes that are not what was declared are not kept under our name.
      await this.objects.deleteObject(key);
    }
    await this.#notifyFailure(document, owner, payload, rejection.code, now);
    this.#capture(document, owner, 'upload_rejected', { code: rejection.code });
    context.log.warn(
      { documentId: document.id, code: rejection.code, reason: rejection.reason },
      'upload rejected',
    );
    return { status: 'rejected', code: rejection.code, reason: rejection.reason };
  }

  /** Tells the vendor who uploaded; an operator reads the file's state in the console instead. */
  async #notifyFailure(
    document: StoredDocument,
    owner: UploadOwner,
    payload: JobPayload<'process-upload'>,
    code: ErrorCode,
    now: Date,
  ): Promise<void> {
    // An expert search shows its own state; the notification links to a tender's page.
    if (
      document.uploadedByUserId === null ||
      owner.kind !== 'organization' ||
      payload.noticeId === undefined
    ) {
      return;
    }
    const row = notificationRow(
      'document_failed',
      { documentId: document.id, noticeId: payload.noticeId, filename: document.filename, code },
      now,
    );
    await this.store.notify(document.uploadedByUserId, owner.organizationId, row.type, row.payload);
  }

  /** Product analytics follow organizations; an operator's upload is not one of their events. */
  #capture(
    document: StoredDocument,
    owner: UploadOwner,
    event: string,
    properties: Readonly<Record<string, string | null>>,
  ): void {
    if (owner.kind !== 'organization') {
      return;
    }
    this.analytics.capture({
      distinctId: document.uploadedByUserId ?? 'system:worker',
      event,
      organizationId: owner.organizationId,
      properties,
    });
  }
}
