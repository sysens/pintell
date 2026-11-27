import { buffer } from 'node:stream/consumers';

import { type AiFailure, isTransientFailure, totalInputTokens } from '@pintell/ai';
import {
  type ScanTranscriber,
  type ScanTranscription,
  TRANSCRIPTION_LIMITS,
  TRANSCRIPTION_PROMPT_VERSION,
} from '@pintell/ai/transcription';
import { awaitsTranscription, ensureError, type ErrorCode } from '@pintell/contracts';
import { splitPdfIsolated } from '@pintell/documents/extract';
import { ObjectStore } from '@pintell/documents/storage';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';

import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { notificationRow } from '../shared/notifications.js';
import { queuePrivateFollowUps } from '../shared/upload-follow-ups.js';
import { transcriptionTokens } from './call-estimate.js';
import { ExpertSearchStore } from './expert-search-store.js';
import { SCAN_TRANSCRIBER } from './extract-config.js';
import { ExtractionStore } from './extraction-store.js';
import { ScanStore, type StoredScan } from './scan-store.js';
import { transcribedText } from './scan-text.js';
import { UploadQuota } from './upload-quota.js';

/** After this many attempts an unanswered transcription is given up, not queued again. */
const LAST_ATTEMPT = 2;

/** One run of the job over one scan. */
interface Attempt {
  readonly scan: StoredScan;
  readonly payload: JobPayload<'transcribe-document'>;
  readonly context: JobContext;
}

/** The error code an organization is shown when its scan could not be transcribed. */
function failureCode(failure: AiFailure | null): ErrorCode {
  // A gateway carries text only; no retry will make it carry a PDF.
  return failure?.reason === 'not_configured' ? 'unsupported_document' : 'service_unavailable';
}

function usageOf(transcription: ScanTranscription): {
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly costUsd: number;
} {
  return transcription.calls.reduce(
    (sum, call) => ({
      // The whole prompt counts, cached or not (see extract-upload.handler.ts).
      inputTokens: sum.inputTokens + totalInputTokens(call.usage),
      outputTokens: sum.outputTokens + call.usage.outputTokens,
      costUsd: sum.costUsd + call.costUsd,
    }),
    { inputTokens: 0, outputTokens: 0, costUsd: 0 },
  );
}

/**
 * Gives an organization's scanned upload a text. A PDF without a text layer
 * is cut into batches of pages; the model transcribes each (`ScanTranscriber`),
 * and the pages become the document's text, which the reading that follows
 * (an expert search's, a notice upload's) treats like any other: it reads the
 * text and checks every quote against it by exact match. What changes is
 * what a match proves, so the text is stored as `transcribed`, with the record
 * of what made it, and the document stays marked as a scan.
 *
 * The work is paid model work done for one organization and is charged to
 * its monthly token budget: the worst case is reserved before the first
 * request and the real usage settled after the last. Pages no answer gave are
 * recorded on the document and marked in its text, never filled in; a scan
 * none of whose pages came back fails, with the code the organization sees.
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
  ) {}

  async handle(
    payload: JobPayload<'transcribe-document'>,
    context: JobContext,
  ): Promise<JobResult> {
    const scan = await this.scans.find(payload.documentId);
    if (scan === null) {
      return { skipped: 'missing' };
    }
    if (scan.origin !== 'uploaded' || scan.ownerOrganizationId !== payload.organizationId) {
      throw new UnrecoverableError(
        `Document ${payload.documentId} is not an upload of organization ${payload.organizationId}.`,
      );
    }
    const attempt = { scan, payload, context };
    if (scan.status === 'fetched') {
      // Transcribed by a run that stopped before handing on: hand on, pay nothing.
      const followUps = await queuePrivateFollowUps(this.jobs, payload, context.requestId);
      return { skipped: 'already_transcribed', followUps };
    }
    if (!awaitsTranscription(scan) || scan.storageKey === null) {
      return { skipped: 'not_queued', status: scan.status };
    }
    if (this.transcriber === null) {
      return this.#fail(attempt, 'service_unavailable', 'no model is configured');
    }
    const object = await this.objects.getObjectStream(scan.storageKey);
    if (object === null) {
      return this.#fail(attempt, 'upload_incomplete', 'the stored file is gone');
    }
    // Bounded: an upload was verified against MAX_UPLOAD_BYTES before it was stored.
    const bytes = new Uint8Array(await buffer(object.body));
    const split = await splitPdfIsolated(
      bytes,
      { pagesPerPart: TRANSCRIPTION_LIMITS.pagesPerRequest },
      { transfer: true },
    );
    if (split.kind === 'failed') {
      return this.#fail(attempt, 'unsupported_document', `split: ${split.detail}`);
    }
    if (split.pageCount > TRANSCRIPTION_LIMITS.maxDocumentPages) {
      const detail = `${String(split.pageCount)} pages, more than a transcription reads`;
      return this.#fail(attempt, 'unsupported_document', detail);
    }
    const batches = split.parts.map((part) => ({
      firstPage: part.firstPage,
      pageCount: part.pageCount,
      pdf: part.bytes,
    }));
    const reservation = await this.quota.reserve(
      payload.organizationId,
      transcriptionTokens(batches.map((batch) => batch.pageCount)),
      this.clock.now(),
    );
    if (reservation === null) {
      return this.#fail(attempt, 'quota_exhausted', 'the monthly token budget is spent');
    }
    let transcription: ScanTranscription;
    try {
      transcription = await this.transcriber.transcribe(batches, { signal: context.signal });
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
    const { failure } = transcription;
    if (transcription.pages.length === 0) {
      const detail =
        failure === null ? 'no page came back' : `${failure.reason}: ${failure.message}`;
      const retry =
        failure !== null &&
        isTransientFailure(failure.reason) &&
        transcription.calls.length === 0 &&
        context.attempt < LAST_ATTEMPT;
      if (retry) {
        // Nothing was billed and the provider may answer later: the queue asks again.
        throw new Error(`Scan ${scan.id} was not transcribed (${detail}).`);
      }
      return this.#fail(attempt, failureCode(failure), detail);
    }
    const text = transcribedText(transcription, split.pageCount);
    const model = transcription.calls[0]?.model ?? 'unknown';
    await this.scans.saveText(
      scan.id,
      {
        text: text.text,
        truncated: text.truncated,
        note: text.note,
        transcription: {
          model,
          promptVersion: TRANSCRIPTION_PROMPT_VERSION,
          pages: split.pageCount,
          missingPages: [...text.missingPages],
          illegibleMarks: text.illegibleMarks,
          ...usage,
          pageSpans: [...text.pageSpans],
        },
      },
      this.clock.now(),
    );
    const followUps = await queuePrivateFollowUps(this.jobs, payload, context.requestId);
    const result = {
      status: 'transcribed',
      pages: split.pageCount,
      pagesRead: text.pagesRead,
      missingPages: text.missingPages.length,
      illegibleMarks: text.illegibleMarks,
      chars: text.text.length,
      truncated: text.truncated,
      model,
      ...usage,
      followUps,
    };
    context.log.info({ documentId: scan.id, ...result, note: text.note }, 'scan transcribed');
    return result;
  }

  /** The scan stays `no_text` with the reason, and whoever waits for it is told. */
  async #fail(
    { scan, payload, context }: Attempt,
    code: ErrorCode,
    detail: string,
  ): Promise<JobResult> {
    const now = this.clock.now();
    await this.scans.fail(scan.id, `${code}: transcription: ${detail}`, now);
    if (payload.expertSearchId !== undefined) {
      // An expert search shows its own state.
      await this.searches.fail(payload.expertSearchId, code, now);
    } else if (payload.noticeId !== undefined && scan.uploadedByUserId !== null) {
      const row = notificationRow(
        'document_failed',
        { documentId: scan.id, noticeId: payload.noticeId, filename: scan.filename, code },
        now,
      );
      await this.store.notify(
        [scan.uploadedByUserId],
        payload.organizationId,
        row.type,
        row.payload,
      );
    }
    context.log.warn({ documentId: scan.id, code, detail }, 'scan not transcribed');
    return { status: 'failed', code, detail: detail.slice(0, 500) };
  }
}
