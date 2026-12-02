import { buffer } from 'node:stream/consumers';

import {
  type ScanTranscriber,
  type ScanTranscription,
  TRANSCRIPTION_PROMPT_VERSION,
} from '@pintell/ai/transcription';
import { awaitsTranscription, ensureError, type ErrorCode } from '@pintell/contracts';
import { ObjectStore } from '@pintell/documents/storage';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';

import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { notificationRow } from '../shared/notifications.js';
import { type PrivateUpload, queuePrivateFollowUps } from '../shared/upload-follow-ups.js';
import { transcriptionTokens } from './call-estimate.js';
import { ExpertSearchStore } from './expert-search-store.js';
import { SCAN_TRANSCRIBER } from './extract-config.js';
import { ExtractionStore } from './extraction-store.js';
import { PublicScanTranscription } from './public-scan-transcription.js';
import { type EarlierTranscription, ScanStore, type StoredScan } from './scan-store.js';
import {
  emptyTranscription,
  scanTextOf,
  splitScan,
  transcribedResult,
  usageOf,
} from './scan-transcription.js';
import { UploadQuota } from './upload-quota.js';

/** One run of the job over one organization's scan. */
interface Attempt {
  readonly scan: StoredScan;
  readonly upload: PrivateUpload;
  readonly context: JobContext;
}

/**
 * Gives a scan a text. A PDF without a text layer is cut into batches of
 * pages; the model transcribes each (`ScanTranscriber`), and the pages become
 * the document's text, which the reading that follows treats like any other:
 * it reads the text and checks every quote against it by exact match. What
 * changes is what a match proves, so the text is stored as `transcribed`,
 * with the record of what made it, and the document stays marked as a scan.
 *
 * An organization's upload (the payload names it) is paid from its monthly
 * token budget: the worst case is reserved before the first request and the
 * real usage settled after the last, and it is handed on for that
 * organization only. A public scan (no organization) is
 * `PublicScanTranscription`'s. Pages no answer gave are recorded on the
 * document and marked in its text, never filled in; a scan none of whose
 * pages came back fails, with the code the organization sees.
 *
 * A scan the organization uploaded before (the same bytes), transcribed
 * whole with the current prompt, is not transcribed again: that text is
 * copied over, free — the same file uploaded twice must not cost twice.
 */
@Injectable()
export class TranscribeDocumentHandler {
  constructor(
    private readonly scans: ScanStore,
    private readonly searches: ExpertSearchStore,
    private readonly store: ExtractionStore,
    @Inject(ObjectStore) private readonly objects: Pick<ObjectStore, 'getObjectStream'>,
    private readonly jobs: JobProducer,
    private readonly clock: Clock,
    @Inject(SCAN_TRANSCRIBER)
    private readonly transcriber: Pick<ScanTranscriber, 'transcribe'> | null,
    private readonly quota: UploadQuota,
    @Inject(PublicScanTranscription)
    private readonly publicScans: Pick<PublicScanTranscription, 'transcribe'>,
  ) {}

  async handle(
    payload: JobPayload<'transcribe-document'>,
    context: JobContext,
  ): Promise<JobResult> {
    const scan = await this.scans.find(payload.documentId);
    if (scan === null) {
      return { skipped: 'missing' };
    }
    const { organizationId } = payload;
    if (organizationId === undefined) {
      return this.publicScans.transcribe(scan, context);
    }
    if (scan.origin !== 'uploaded' || scan.ownerOrganizationId !== organizationId) {
      throw new UnrecoverableError(
        `Document ${payload.documentId} is not an upload of organization ${organizationId}.`,
      );
    }
    const upload: PrivateUpload = { ...payload, organizationId };
    const attempt = { scan, upload, context };
    if (scan.status === 'fetched') {
      // Transcribed by a run that stopped before handing on: hand on, pay nothing.
      const followUps = await queuePrivateFollowUps(this.jobs, upload, context.requestId);
      return { skipped: 'already_transcribed', followUps };
    }
    if (!awaitsTranscription(scan) || scan.storageKey === null) {
      return { skipped: 'not_queued', status: scan.status };
    }
    const earlier = await this.scans.earlierTranscription(scan, TRANSCRIPTION_PROMPT_VERSION);
    if (earlier !== null) {
      return this.#reuse(attempt, earlier);
    }
    if (this.transcriber === null) {
      return this.#fail(attempt, 'service_unavailable', 'no model is configured');
    }
    const object = await this.objects.getObjectStream(scan.storageKey);
    if (object === null) {
      return this.#fail(attempt, 'upload_incomplete', 'the stored file is gone');
    }
    // Bounded: an upload was verified against MAX_UPLOAD_BYTES before it was stored.
    const split = await splitScan(new Uint8Array(await buffer(object.body)));
    if (split.kind === 'failed') {
      return this.#fail(attempt, split.code, split.detail);
    }
    const reservation = await this.quota.reserve(
      organizationId,
      transcriptionTokens(split.batches.map((batch) => batch.pageCount)),
      this.clock.now(),
    );
    if (reservation === null) {
      return this.#fail(attempt, 'quota_exhausted', 'the monthly token budget is spent');
    }
    let transcription: ScanTranscription;
    try {
      transcription = await this.transcriber.transcribe(split.batches, {
        signal: context.signal,
      });
    } catch (caught) {
      await this.quota.release(reservation);
      throw ensureError(caught);
    }
    const usage = usageOf(transcription);
    if (transcription.calls.length === 0) {
      await this.quota.release(reservation);
    } else {
      await this.quota.settle(reservation, usage.inputTokens, usage.outputTokens);
    }
    if (transcription.pages.length === 0) {
      const empty = emptyTranscription(transcription, context.attempt);
      if (empty.retry) {
        // Nothing was billed and the provider may answer later: the queue asks again.
        throw new Error(`Scan ${scan.id} was not transcribed (${empty.detail}).`);
      }
      return this.#fail(attempt, 'service_unavailable', empty.detail);
    }
    const { scanText, pagesRead, model } = scanTextOf(transcription, split.pageCount);
    await this.scans.saveText(scan.id, scanText, this.clock.now());
    const followUps = await queuePrivateFollowUps(this.jobs, upload, context.requestId);
    const result = transcribedResult(scanText, pagesRead, model, followUps);
    context.log.info({ documentId: scan.id, ...result, note: scanText.note }, 'scan transcribed');
    return result;
  }

  /**
   * The organization uploaded the very same scan before and it was transcribed
   * whole: that text is this document's too, with no request and no charge.
   */
  async #reuse(
    { scan, upload, context }: Attempt,
    earlier: EarlierTranscription,
  ): Promise<JobResult> {
    await this.scans.saveText(scan.id, earlier.text, this.clock.now());
    const followUps = await queuePrivateFollowUps(this.jobs, upload, context.requestId);
    const result = {
      status: 'reused',
      from: earlier.documentId,
      chars: earlier.text.text.length,
      followUps,
    };
    context.log.info({ documentId: scan.id, ...result }, 'scan transcription reused');
    return result;
  }

  /** The scan stays `no_text` with the reason, and whoever waits for it is told. */
  async #fail(
    { scan, upload, context }: Attempt,
    code: ErrorCode,
    detail: string,
  ): Promise<JobResult> {
    const now = this.clock.now();
    await this.scans.fail(scan.id, `${code}: transcription: ${detail}`, now);
    if (upload.expertSearchId !== undefined) {
      // An expert search shows its own state.
      await this.searches.fail(upload.expertSearchId, code, now);
    } else if (upload.noticeId !== undefined && scan.uploadedByUserId !== null) {
      const row = notificationRow(
        'document_failed',
        { documentId: scan.id, noticeId: upload.noticeId, filename: scan.filename, code },
        now,
      );
      await this.store.notify(
        [scan.uploadedByUserId],
        upload.organizationId,
        row.type,
        row.payload,
      );
    }
    context.log.warn({ documentId: scan.id, code, detail }, 'scan not transcribed');
    return { status: 'failed', code, detail: detail.slice(0, 500) };
  }
}
