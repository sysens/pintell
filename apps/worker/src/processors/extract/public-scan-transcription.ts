import { buffer } from 'node:stream/consumers';

import type { ClaudeClient } from '@pintell/ai';
import type { ScanTranscriber, ScanTranscription } from '@pintell/ai/transcription';
import { awaitsTranscription } from '@pintell/contracts';
import { ObjectStore } from '@pintell/documents/storage';
import { Inject, Injectable } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import { CLAUDE_CLIENT, WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { DocumentStore } from '../harvest/document-store.js';
import { PublicDocumentFollowUps } from '../harvest/public-document-follow-ups.js';
import { documentReadScope } from '../shared/focus.js';
import { transcriptionCall } from './call-estimate.js';
import { SCAN_TRANSCRIBER } from './extract-config.js';
import { PUBLIC_SCAN_RETRY_MS } from './public-scan-rules.js';
import { PublicScanStore } from './public-scan-store.js';
import { ScanStore, type StoredScan } from './scan-store.js';
import {
  emptyTranscription,
  scanTextOf,
  splitScan,
  transcribedResult,
} from './scan-transcription.js';
import { SpendGuard } from './spend-cap.js';

/**
 * Gives a public scan a text: a document of an open notice in the reading
 * scope (`documentReadScope`) that came without a text layer, queued by the
 * extraction sweep or a notice pass (`PublicScanSweep`). The transcription is the one an
 * organization's upload gets; what differs is who pays and where it goes.
 *
 * - Its worst case is held against the public spend ceilings before the
 *   first request (`SpendGuard`, as a notice pass holds its calls), and its
 *   calls are logged as `public_transcription`, which the ceilings count.
 * - The text is handed on as a fetched public document is
 *   (`PublicDocumentFollowUps`): indexed, and read for the open notices of the
 *   scope linking it. A notice another of whose scans is still being
 *   transcribed is left to that one: the last scan to finish, read or failed,
 *   hands the notice on, so a tender with three scans is read again once, not
 *   three times.
 * - Nobody waits on it, so a failure is recorded on the row for the operator
 *   (`<reason>: transcription: <detail>`). A failure that cost nothing (no
 *   model, the provider unreachable, a ceiling reached, no notice in scope
 *   any more) sets when the sweep may queue it again; one that was billed, or
 *   a file that cannot be read, is not retried on its own.
 */
@Injectable()
export class PublicScanTranscription {
  readonly #public: PublicDocumentFollowUps;

  constructor(
    private readonly scans: ScanStore,
    @Inject(DocumentStore)
    private readonly documents: Pick<DocumentStore, 'openNoticesLinking'>,
    @Inject(ObjectStore) private readonly objects: Pick<ObjectStore, 'getObjectStream'>,
    @Inject(SCAN_TRANSCRIBER)
    private readonly transcriber: Pick<ScanTranscriber, 'transcribe'> | null,
    private readonly spend: SpendGuard,
    private readonly clock: Clock,
    @Inject(PublicScanStore)
    private readonly queued: Pick<PublicScanStore, 'noticesAwaitingScans'>,
    jobs: JobProducer,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
    @Inject(CLAUDE_CLIENT) claude: ClaudeClient | null,
  ) {
    this.#public = new PublicDocumentFollowUps(documents, jobs, settings, claude);
  }

  async transcribe(scan: StoredScan, context: JobContext): Promise<JobResult> {
    if (scan.ownerOrganizationId !== null) {
      throw new UnrecoverableError(`Document ${scan.id} is an organization's upload.`);
    }
    if (scan.status === 'fetched') {
      if ((await this.scans.transcribed(scan.id)) === null) {
        return { skipped: 'has_text' };
      }
      // Transcribed by a run that stopped before handing on: hand on, pay nothing.
      const followUps = await this.#handOn(scan, context, true);
      return { skipped: 'already_transcribed', followUps };
    }
    if (!awaitsTranscription(scan) || scan.storageKey === null) {
      return { skipped: 'not_queued', status: scan.status };
    }
    const scope = documentReadScope(this.settings.features);
    const linking = await this.documents.openNoticesLinking(scan.id, this.clock.now(), scope);
    if (linking.length === 0) {
      return this.#fail(scan, 'out_of_scope', 'no open notice in the reading scope', true, context);
    }
    if (this.transcriber === null) {
      return this.#fail(scan, 'service_unavailable', 'no model is configured', true, context);
    }
    const object = await this.objects.getObjectStream(scan.storageKey);
    if (object === null) {
      return this.#fail(scan, 'file_missing', 'the stored file is gone', false, context);
    }
    // Bounded: a public file was stored under the harvest's size limit.
    // A longer scan is read as far as its text could go: its first pages.
    const split = await splitScan(new Uint8Array(await buffer(object.body)), {
      firstPagesOnly: true,
    });
    if (split.kind === 'failed') {
      return this.#fail(scan, split.code, split.detail, false, context);
    }
    const hold = this.spend.open('public_transcription');
    let transcription: ScanTranscription;
    try {
      // The whole worst case before the first request: a scan is never read in part for want of budget.
      const cap = await hold.cover(
        split.batches.map((batch) => transcriptionCall(batch.pageCount)),
      );
      if (cap !== null) {
        const detail = `the ${cap} spend ceiling is reached`;
        return await this.#fail(scan, 'spend_cap', detail, cap !== 'unpriced', context);
      }
      transcription = await this.transcriber.transcribe(split.batches, {
        signal: context.signal,
        feature: 'public_transcription',
      });
    } finally {
      // Its calls are in `ai_calls` as they returned; the ceilings read them there.
      await this.spend.release(hold);
    }
    const { failure } = transcription;
    this.spend.noteFailure(
      failure === null ? null : `${failure.reason}: ${failure.message}`,
      this.clock.now(),
    );
    if (transcription.pages.length === 0) {
      const empty = emptyTranscription(transcription, context.attempt);
      if (empty.retry) {
        // Nothing was billed and the provider may answer later: the queue asks again.
        throw new Error(`Scan ${scan.id} was not transcribed (${empty.detail}).`);
      }
      return this.#fail(scan, 'service_unavailable', empty.detail, !empty.billed, context);
    }
    const { scanText, pagesRead, model } = scanTextOf(transcription, split.pageCount);
    await this.scans.saveText(scan.id, scanText, this.clock.now());
    const followUps = await this.#handOn(scan, context, true);
    const result = { ...transcribedResult(scanText, pagesRead, model, followUps), public: true };
    context.log.info({ documentId: scan.id, ...result, note: scanText.note }, 'scan transcribed');
    return result;
  }

  /**
   * Indexing (`index`: the scan has a text now) and a new reading of the open
   * notices of the scope linking it, but for those still waiting on another
   * of their scans.
   */
  async #handOn(scan: StoredScan, context: JobContext, index: boolean): Promise<string[]> {
    const now = this.clock.now();
    const except = await this.queued.noticesAwaitingScans(scan.id, now);
    return this.#public.queue(scan.id, now, context, { index, except });
  }

  /** The scan stays `no_text` with the reason; `retry`: the sweep may queue it again later. */
  async #fail(
    scan: StoredScan,
    reason: string,
    detail: string,
    retry: boolean,
    context: JobContext,
  ): Promise<JobResult> {
    const now = this.clock.now();
    const retryAt = retry ? new Date(now.getTime() + PUBLIC_SCAN_RETRY_MS) : null;
    await this.scans.fail(scan.id, `${reason}: transcription: ${detail}`, now, retryAt);
    // The scans of its notices that finished first were left to this one.
    await this.#handOn(scan, context, false);
    context.log.warn(
      { documentId: scan.id, reason, detail, retryAt },
      'public scan not transcribed',
    );
    return {
      status: 'failed',
      code: reason,
      detail: detail.slice(0, 500),
      retryAt: retryAt?.toISOString() ?? null,
    };
  }
}
