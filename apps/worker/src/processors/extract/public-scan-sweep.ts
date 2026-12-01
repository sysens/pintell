import { ensureError } from '@pintell/contracts';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import { ErrorReporter } from '../../infra/error-reporter.js';
import { JobProducer } from '../../infra/job-producer.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext } from '../../runtime/handler.js';
import { documentReadScope } from '../shared/focus.js';
import {
  PUBLIC_SCAN_COPIES_PER_SWEEP,
  PUBLIC_SCANS_PER_SWEEP,
  type ScopeNotice,
  scansToQueue,
} from './public-scan-rules.js';
import { PublicScanStore } from './public-scan-store.js';

export interface SweptScans {
  /** Scans queued for transcription. */
  readonly transcriptions: number;
  /** Mirrored scans whose bytes were asked for first. */
  readonly copies: number;
}

/** One notice's scans queued, and whether any of them is being transcribed now. */
export interface NoticeScans extends SweptScans {
  /** Some scan of the notice is queued for transcription: its reading of documents can wait. */
  readonly awaiting: boolean;
}

const NONE: NoticeScans = { transcriptions: 0, copies: 0, awaiting: false };

/**
 * Public scans queued for transcription (`transcribe-document` with no
 * organization): a document of an open notice in the reading scope
 * (`documentReadScope`: a tender an organization asked about, or a focus
 * notice under automatic extraction) that came without a text layer, and that
 * the notice's reading would take (`scansWorthReading`). A mirrored scan whose
 * bytes are still at the aggregator is copied first and queued afterwards.
 *
 * Two ways in. The extraction sweep (`queue`) covers every way a public
 * document arrives (harvest, capture, archive, an operator's upload, the
 * mirror) and the scans stored before it existed. A paid notice pass
 * (`queueFor`) queues its own notice's scans at once: the way in for a tender
 * someone asked about while automatic extraction, and with it the sweep, is off.
 */
@Injectable()
export class PublicScanSweep {
  constructor(
    private readonly store: PublicScanStore,
    private readonly jobs: JobProducer,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
    private readonly reporter: ErrorReporter,
  ) {}

  /** Every open notice of the scope, soonest deadline first, within the per-sweep limits. */
  async queue(context: JobContext): Promise<SweptScans> {
    const now = this.clock.now();
    const scope = documentReadScope(this.settings.features);
    return this.#queue(await this.store.scopeNotices(now, scope), now, context);
  }

  /**
   * One notice's scans, when it is in the scope, and whether any is being
   * transcribed now (queued by this pass or earlier). Never fails the pass
   * that asks: a scan left unqueued is the sweep's, or the next pass's, and
   * the pass then reads what it has.
   */
  async queueFor(noticeId: string, context: JobContext): Promise<NoticeScans> {
    try {
      const now = this.clock.now();
      const scope = documentReadScope(this.settings.features);
      const notices = await this.store.scopeNotices(now, scope, noticeId);
      const queued = await this.#queue(notices, now, context);
      const awaiting = notices.length > 0 && (await this.store.noticeAwaitsScans(noticeId, now));
      return { ...queued, awaiting };
    } catch (caught) {
      const error = ensureError(caught);
      context.log.error({ err: error, noticeId }, 'public scans not queued');
      this.reporter.captureError(error, { followUp: 'transcribe-document', noticeId });
      return NONE;
    }
  }

  async #queue(
    notices: readonly ScopeNotice[],
    now: Date,
    context: JobContext,
  ): Promise<SweptScans> {
    const choices = scansToQueue(
      notices,
      now,
      { rfpInTor: this.settings.features.rfpInTorCompliance },
      { transcriptions: PUBLIC_SCANS_PER_SWEEP, copies: PUBLIC_SCAN_COPIES_PER_SWEEP },
    );
    const transcribe: string[] = [];
    for (const choice of choices.filter((scan) => scan.stored)) {
      // Marked first: a job lost after this is queued again once the mark is old.
      if (await this.store.markQueued(choice.documentId, choice.pages, now)) {
        transcribe.push(choice.documentId);
      }
    }
    const copy = choices.filter((scan) => !scan.stored).map((scan) => scan.documentId);
    const options = { requestId: context.requestId };
    if (transcribe.length > 0) {
      await this.jobs.enqueueMany(
        'extract',
        'transcribe-document',
        transcribe.map((documentId) => ({ documentId })),
        options,
      );
    }
    if (copy.length > 0) {
      await this.jobs.enqueueMany(
        'mirror',
        'mirror-document-bytes',
        copy.map((documentId) => ({ documentId, reason: 'read' as const })),
        options,
      );
    }
    if (choices.length > 0) {
      context.log.info({ transcribe, copy }, 'public scans queued');
    }
    return { transcriptions: transcribe.length, copies: copy.length };
  }
}
