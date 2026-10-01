import { Inject, Injectable } from '@nestjs/common';
import type { JobAccepted, NeighboursActionBody, ReindexActionBody } from '@pintell/contracts';

import { AppError } from '../../../common/errors/app-error.js';
import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { JobsService } from '../../../infrastructure/queue/jobs.service.js';
import type { AuditWriter, JobProducer } from '../ingestion/ingestion.service.js';
import { acceptJobs } from '../ingestion/job-audit.js';
import type { ConsoleActor } from '../shared/actor.js';
import { type ConsoleSettings, InjectConsoleSettings } from '../shared/console-settings.js';

/**
 * Index operations (legacy `archive_to_qdrant`, `compute_similar_awards`).
 * A real re-index needs the indexing switch and an embedding key, or every
 * job it queues would skip or fail; its dry run spends nothing and always
 * runs. Neighbours read stored vectors only, so no switch applies.
 */
@Injectable()
export class IndexActionsService {
  constructor(
    @Inject(JobsService) private readonly jobs: JobProducer,
    @Inject(AuditService) private readonly audit: AuditWriter,
    @InjectConsoleSettings() private readonly settings: ConsoleSettings,
  ) {}

  async reindex(body: ReindexActionBody, actor: ConsoleActor): Promise<JobAccepted> {
    if (!body.dryRun && !this.settings.indexingEnabled) {
      throw new AppError('feature_disabled', 409, 'Indexing is switched off (INDEXING_ENABLED).');
    }
    if (!body.dryRun && !this.settings.embeddingsAvailable) {
      throw new AppError('feature_disabled', 409, 'Embeddings need a Gemini key.');
    }
    const job = await this.jobs.enqueue(
      'index',
      'reindex-scope',
      {
        kind: body.kind,
        focus: body.focus,
        dryRun: body.dryRun,
        continueUntilDone: !body.dryRun && body.continueUntilDone,
        ...(body.limit === undefined ? {} : { limit: body.limit }),
      },
      { requestId: actor.requestId },
    );
    return acceptJobs(this.audit, [job], actor, body.dryRun ? 'index.dry_run' : 'index.reindex', {
      kind: body.kind,
      focus: body.focus,
      limit: body.limit ?? null,
      continueUntilDone: body.continueUntilDone,
    });
  }

  async neighbours(body: NeighboursActionBody, actor: ConsoleActor): Promise<JobAccepted> {
    const job = await this.jobs.enqueue(
      'index',
      'recompute-neighbours',
      {
        everywhere: body.everywhere,
        recompute: body.recompute,
        continueUntilDone: body.continueUntilDone,
        ...(body.limit === undefined ? {} : { limit: body.limit }),
      },
      { requestId: actor.requestId },
    );
    return acceptJobs(this.audit, [job], actor, 'neighbours.recompute', {
      everywhere: body.everywhere,
      recompute: body.recompute,
      limit: body.limit ?? null,
      continueUntilDone: body.continueUntilDone,
    });
  }
}
