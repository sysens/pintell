import { setTimeout as delay } from 'node:timers/promises';

import type { ClaudeClient } from '@pintell/ai';
import type { DocumentStatus, ErrorCode } from '@pintell/contracts';
import { archiveFormat } from '@pintell/documents/archive';
import { extractDocument } from '@pintell/documents/extract';
import {
  DocumentFetcher,
  type FetchOutcome,
  hostKey,
  HostThrottle,
  isRetryableStatus,
  mediaType,
  suffixForFormat,
} from '@pintell/documents/fetch';
import { ObjectStore, sanitizeFilename } from '@pintell/documents/storage';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import { CLAUDE_CLIENT, WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { notificationRow } from '../shared/notifications.js';
import { attemptFailure, extractedContent, filenameFromUrl } from './document-outcome.js';
import { DocumentStore, type StoredBytes, type StoredDocument } from './document-store.js';
import { ArchiveReader } from './harvested-archive.js';
import { PublicDocumentFollowUps } from './public-document-follow-ups.js';

/** Who submitted a private URL document; null for the public mirror. */
interface Submission {
  readonly organizationId: string;
  readonly userId: string | null;
}

function submittedBy(document: StoredDocument): Submission | null {
  if (document.origin !== 'uploaded' || document.ownerOrganizationId === null) {
    return null;
  }
  return { organizationId: document.ownerOrganizationId, userId: document.uploadedByUserId };
}

/** The contract error code a vendor sees when their submitted URL could not be read. */
function submissionFailureCode(status: DocumentStatus): ErrorCode {
  switch (status) {
    case 'rejected':
      return 'document_rejected';
    case 'access_denied':
      return 'permission_denied';
    case 'no_text':
      return 'unsupported_document';
    case 'pending':
    case 'awaiting_upload':
    case 'unreachable':
    case 'fetched':
      return 'service_unavailable';
  }
}

/**
 * Fetches one document by URL through the SSRF-safe fetcher (L-18, R7: every
 * redirect hop re-vetted, connections pinned to the checked address, 60 MB
 * cap), stores the bytes content-addressed in R2 (L-20), extracts text and PDF
 * line geometry (L-19), and hands the result on. A mirrored document goes to
 * indexing and to extraction of the open focus notices linking it, and a
 * mirrored archive is opened so each document inside it does the same as a
 * row of its own (`ArchiveReader`); a URL a vendor submitted (L-21) goes to
 * private extraction and indexing for that organization only, and its failure
 * is reported to the vendor at once.
 */
@Injectable()
export class FetchDocumentHandler {
  readonly #public: PublicDocumentFollowUps;

  constructor(
    private readonly store: DocumentStore,
    @Inject(DocumentFetcher) private readonly fetcher: Pick<DocumentFetcher, 'fetch'>,
    private readonly throttle: HostThrottle,
    @Inject(ObjectStore) private readonly objects: Pick<ObjectStore, 'putContent'>,
    private readonly jobs: JobProducer,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
    @Inject(CLAUDE_CLIENT) claude: ClaudeClient | null,
    @Inject(ArchiveReader) private readonly archives: Pick<ArchiveReader, 'read'>,
  ) {
    this.#public = new PublicDocumentFollowUps(store, jobs, settings, claude);
  }

  async handle(payload: JobPayload<'fetch-document'>, context: JobContext): Promise<JobResult> {
    const document = await this.store.load(payload.documentId);
    if (document === null) {
      return { skipped: 'missing' };
    }
    if (document.url === null) {
      // A file upload: its bytes arrive through R2, never through this fetcher.
      return { skipped: 'no_url' };
    }
    const submitted = submittedBy(document);
    // The harvest switch governs the mirror only; a vendor's URL submission is
    // processed on request.
    if (submitted === null && !this.settings.features.harvest) {
      return { skipped: 'disabled' };
    }
    if (!isRetryableStatus(document.status)) {
      return { skipped: 'settled', status: document.status };
    }
    const outcome = await this.#fetchPolitely(document.url, context.signal);
    const now = this.clock.now();
    if (outcome.kind !== 'ok') {
      const attempt = attemptFailure(
        outcome,
        document.attempts,
        now,
        this.settings.tunables.harvest.retry,
      );
      // A vendor gets one attempt and an immediate answer (and can resubmit);
      // the mirror's multi-day retry ladder would leave them waiting silently.
      const failure = submitted === null ? attempt : { ...attempt, nextAttemptAt: null };
      await this.store.recordFailure(document.id, failure);
      if (submitted !== null) {
        await this.#notifyFailed(document, submitted, submissionFailureCode(failure.status), now);
      }
      context.log.info(
        { documentId: document.id, status: failure.status, error: failure.lastError },
        'document not fetched',
      );
      return {
        status: failure.status,
        attempts: failure.attempts,
        retryAt: failure.nextAttemptAt?.toISOString() ?? null,
      };
    }
    const contentType = mediaType(outcome.contentType);
    const stored = await this.objects.putContent(outcome.bytes, {
      suffix: suffixForFormat(outcome.format),
      contentType: contentType === '' ? 'application/octet-stream' : contentType,
    });
    const filename = filenameFromUrl(outcome.finalUrl);
    const bytes: StoredBytes = {
      sha256: stored.sha256,
      storageKey: stored.key,
      sizeBytes: stored.size,
      contentType: outcome.contentType?.slice(0, 200) ?? null,
      httpStatus: outcome.status,
      filename: filename === null ? null : sanitizeFilename(filename),
    };
    // Only a public archive is opened: the documents inside become public rows.
    if (submitted === null && archiveFormat(outcome.bytes) !== null) {
      return this.#readArchive(document, outcome.bytes, bytes, now, context);
    }
    // Stored already: the bytes move to the parsing thread rather than being copied.
    const content = extractedContent(
      await extractDocument(outcome.bytes, {
        format: outcome.format,
        contentType: outcome.contentType,
        isolate: true,
        transfer: true,
      }),
    );
    await this.store.saveContent(document.id, bytes, content, document.attempts + 1, now);
    let followUps: string[] = [];
    if (submitted !== null) {
      followUps =
        content.status === 'fetched'
          ? await this.#submissionFollowUps(document.id, submitted, context)
          : [];
      if (content.status !== 'fetched') {
        await this.#notifyFailed(document, submitted, 'unsupported_document', now);
      }
    } else if (content.status === 'fetched') {
      followUps = await this.#public.queue(document.id, now, context);
    }
    return {
      status: content.status,
      format: content.format,
      chars: content.text.length,
      spans: content.spans.length,
      alreadyStored: !stored.created,
      followUps,
    };
  }

  /** A public archive: its documents become rows of their own, each read and handed on. */
  async #readArchive(
    document: StoredDocument,
    archive: Uint8Array,
    bytes: StoredBytes,
    now: Date,
    context: JobContext,
  ): Promise<JobResult> {
    const reading = await this.archives.read(
      { id: document.id, bytes: archive, sha256: bytes.sha256, filename: bytes.filename },
      now,
    );
    // After its documents: a crash in between leaves the archive due, never settled half-read.
    await this.store.saveContent(document.id, bytes, reading.content, document.attempts + 1, now);
    const readable = reading.members.filter((member) => member.readable);
    const followUps = new Set<string>();
    for (const member of readable) {
      for (const queued of await this.#public.queue(member.documentId, now, context)) {
        followUps.add(queued);
      }
    }
    return {
      status: reading.content.status,
      archive: {
        documents: reading.members.length,
        readable: readable.length,
        skipped: reading.skipped,
      },
      error: reading.content.problem,
      followUps: [...followUps],
    };
  }

  /** Waits out the host's politeness slot; concurrent jobs on one host queue behind each other. */
  async #fetchPolitely(url: string, signal: AbortSignal): Promise<FetchOutcome> {
    const host = hostKey(url);
    if (host === null) {
      return this.fetcher.fetch(url, { signal });
    }
    const wait = this.throttle.reserve(host);
    if (wait > 0) {
      await delay(wait, undefined, { signal });
    }
    try {
      return await this.fetcher.fetch(url, { signal });
    } finally {
      this.throttle.release(host);
    }
  }

  /** A readable vendor submission goes to private extraction and indexing for its owner only. */
  async #submissionFollowUps(
    documentId: string,
    submission: Submission,
    context: JobContext,
  ): Promise<string[]> {
    const noticeId = await this.store.linkedNotice(documentId);
    if (noticeId === null) {
      context.log.warn({ documentId }, 'submitted document is not linked to a notice');
      return [];
    }
    const options = { requestId: context.requestId };
    const upload = { documentId, organizationId: submission.organizationId, noticeId };
    await this.jobs.enqueue('extract', 'extract-upload', upload, options);
    await this.jobs.enqueue('index', 'index-document', { documentId }, options);
    return ['extract-upload', 'index-document'];
  }

  async #notifyFailed(
    document: StoredDocument,
    submission: Submission,
    code: ErrorCode,
    now: Date,
  ): Promise<void> {
    const noticeId = await this.store.linkedNotice(document.id);
    if (submission.userId === null || noticeId === null) {
      return;
    }
    const row = notificationRow(
      'document_failed',
      { documentId: document.id, noticeId, filename: document.filename, code },
      now,
    );
    await this.store.notify(submission.userId, submission.organizationId, row.type, row.payload);
  }
}
