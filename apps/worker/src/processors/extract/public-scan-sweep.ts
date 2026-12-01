import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext } from '../../runtime/handler.js';
import { documentReadScope } from '../shared/focus.js';
import {
  PUBLIC_SCAN_COPIES_PER_SWEEP,
  PUBLIC_SCANS_PER_SWEEP,
  scansToQueue,
} from './public-scan-rules.js';
import { PublicScanStore } from './public-scan-store.js';

export interface SweptScans {
  /** Scans queued for transcription. */
  readonly transcriptions: number;
  /** Mirrored scans whose bytes were asked for first. */
  readonly copies: number;
}

/**
 * The extraction sweep's step for public scans: a document of an open notice
 * in the reading scope (`documentReadScope`, the scope a fetched document is
 * read again for) that came without a text layer, and that the notice's
 * reading would take (`scansWorthReading`), is queued for transcription
 * (`transcribe-document` with no organization). One step covers every way a
 * public document arrives (harvest, capture, archive, an operator's upload,
 * the mirror) and the scans stored before it existed. A mirrored scan whose
 * bytes are still at the aggregator is copied first and queued by a later
 * sweep.
 */
@Injectable()
export class PublicScanSweep {
  constructor(
    private readonly store: PublicScanStore,
    private readonly jobs: JobProducer,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
  ) {}

  async queue(context: JobContext): Promise<SweptScans> {
    const { features } = this.settings;
    const scope = documentReadScope(features);
    if (scope === null) {
      return { transcriptions: 0, copies: 0 };
    }
    const now = this.clock.now();
    const choices = scansToQueue(
      await this.store.scopeNotices(now, scope),
      now,
      { rfpInTor: features.rfpInTorCompliance },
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
