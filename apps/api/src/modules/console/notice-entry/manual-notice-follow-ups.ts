import { Inject, Injectable } from '@nestjs/common';
import { ensureError } from '@pintell/contracts';
import { defaultLayers } from '@pintell/domain/compliance';
import { planNoticeFollowUps, type WrittenNotice } from '@pintell/domain/tenders';
import { dispatchNoticeFollowUps, type FollowUpOutcome, type JobSink } from '@pintell/jobs';
import { InjectPinoLogger } from 'nestjs-pino';

import type { LogSink } from '../../../common/logging/log-sink.js';
import { JobsService } from '../../../infrastructure/queue/jobs.service.js';
import { type ConsoleSettings, InjectConsoleSettings } from '../shared/console-settings.js';

/** What was written, as follow-up planning reads it. */
export interface ManualWrite {
  readonly notice: WrittenNotice;
  readonly created: boolean;
  /** Nobody set the direction: classify now. */
  readonly unclassified: boolean;
  /** Link documents registered by this save, fetched by the harvest. */
  readonly fetchDocumentIds: readonly string[];
}

/**
 * Hands a saved manual notice on exactly as a sync write is handed on
 * (`planNoticeFollowUps` + `dispatchNoticeFollowUps`, shared with the
 * worker): link discovery, the instant saved-search digest, indexing and
 * extraction when their switches are on, plus classification of a notice
 * left unclassified and the fetch of the links the operator gave. A step
 * that cannot be queued is logged and reported back, never thrown: the
 * notice is saved, and the periodic sweeps catch up.
 */
@Injectable()
export class ManualNoticeFollowUps {
  constructor(
    @Inject(JobsService) private readonly jobs: JobSink,
    @InjectConsoleSettings() private readonly settings: ConsoleSettings,
    @InjectPinoLogger(ManualNoticeFollowUps.name) private readonly logger: LogSink,
  ) {}

  async dispatch(write: ManualWrite, requestId: string, now: Date): Promise<FollowUpOutcome> {
    const plan = planNoticeFollowUps(
      {
        created: write.created ? [write.notice] : [],
        updated: write.created ? [] : [write.notice],
        unclassified: write.unclassified ? [write.notice.id] : [],
      },
      {
        now,
        flags: {
          harvest: this.settings.harvestEnabled,
          indexing: this.settings.indexingEnabled,
          extraction: this.settings.extractionEnabled,
          focusCountryGroup: this.settings.focusGroup,
        },
      },
    );
    const onFailure = (step: string, error: Error) => {
      this.logger.warn(
        { err: error, followUp: step, noticeId: write.notice.id },
        'follow-up could not be queued',
      );
    };
    const outcome = await dispatchNoticeFollowUps(plan, this.jobs, {
      layers: defaultLayers(this.settings.modelAvailable),
      requestId,
      onFailure,
    });
    if (write.fetchDocumentIds.length === 0) {
      return outcome;
    }
    try {
      await this.jobs.enqueueMany(
        'harvest',
        'fetch-document',
        write.fetchDocumentIds.map((documentId) => ({ documentId })),
        { requestId },
      );
      return { queued: [...outcome.queued, 'fetch-document'], failed: outcome.failed };
    } catch (caught) {
      onFailure('fetch-document', ensureError(caught));
      return { queued: outcome.queued, failed: [...outcome.failed, 'fetch-document'] };
    }
  }
}
