import { Inject, Injectable } from '@nestjs/common';
import type {
  BackfillActionBody,
  EnrichActionBody,
  EnrichStep,
  ExtractActionBody,
  JobAccepted,
  JsonObject,
  SyncActionBody,
} from '@pintell/contracts';
import { defaultLayers } from '@pintell/domain/compliance';
import { ENRICH_STEP_JOBS, type EnqueuedJob } from '@pintell/jobs';

import { AppError } from '../../../common/errors/app-error.js';
import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { JobsService } from '../../../infrastructure/queue/jobs.service.js';
import type { ConsoleActor } from '../shared/actor.js';
import { type ConsoleSettings, InjectConsoleSettings } from '../shared/console-settings.js';
import { invalidField } from '../shared/errors.js';
import { IngestionRepository } from './ingestion.repository.js';
import type { AuditWriter, JobProducer } from './ingestion.service.js';
import { acceptJobs } from './job-audit.js';

/** Page caps of the job payloads (`@pintell/jobs`), tighter than the console contract's. */
const ADB_MAX_PAGES = 50;
const BACKFILL_MAX_PAGES = 200;
const EXTRACT_SWEEP_MAX = 200;
/** Batch caps per enrichment job (`@pintell/jobs` payloads/operations). */
export const ENRICH_STEP_LIMITS: Readonly<Record<EnrichStep, number>> = {
  classify: 500,
  parse_awards: 5000,
  sync_projects: 200,
  enrich_websites: 100,
  enrich_team_leads: 100,
};

export type NoticeLookup = Pick<IngestionRepository, 'noticeExists' | 'findPartition'>;

function tooBig(path: string, max: number): AppError {
  return invalidField(path, 'too_big', `At most ${max} for this job.`);
}

function unsupported(path: string, message: string): AppError {
  return invalidField(path, 'unsupported', message);
}

/** ADB and EBRD listings have no country, method or page-size filter upstream. */
function refuseWorldBankFilters(body: SyncActionBody): void {
  for (const path of ['country', 'methodCode', 'rows'] as const) {
    if (body[path] !== undefined) {
      throw unsupported(path, 'Only a World Bank sync can be narrowed this way.');
    }
  }
}

/**
 * Manual triggers (L-45): each queues the job the schedule would, marked as
 * an operator run, deduplicated against identical pending work. The payload
 * limits of `@pintell/jobs` are checked here first, so a value the contract
 * allows but the job does not becomes a 400, never a failed enqueue.
 */
@Injectable()
export class ActionsService {
  constructor(
    @Inject(IngestionRepository) private readonly lookup: NoticeLookup,
    @Inject(JobsService) private readonly jobs: JobProducer,
    @Inject(AuditService) private readonly audit: AuditWriter,
    @InjectConsoleSettings() private readonly settings: ConsoleSettings,
  ) {}

  /**
   * Country, method code and rows per page narrow a World Bank run (the only
   * source with a filtered search API); a profile refresh re-reads the pages
   * behind the ADB and EBRD listings. AIIB is a single static register without profiles. A knob the source cannot honour is a
   * 400 naming it, never silently dropped.
   */
  async sync(body: SyncActionBody, actor: ConsoleActor): Promise<JobAccepted> {
    const options = { requestId: actor.requestId };
    const pages = body.pages === undefined ? {} : { pages: body.pages };
    let job: EnqueuedJob;
    switch (body.source) {
      case 'worldbank':
        if (body.refreshProfiles) {
          throw unsupported('refreshProfiles', 'World Bank notices have no profile page.');
        }
        job = await this.jobs.enqueue(
          'ingest',
          'sync-worldbank',
          {
            trigger: 'operator',
            ...pages,
            ...(body.country === undefined ? {} : { country: body.country }),
            ...(body.methodCode === undefined ? {} : { methodCode: body.methodCode }),
            ...(body.rows === undefined ? {} : { rows: body.rows }),
          },
          options,
        );
        break;
      case 'adb':
        refuseWorldBankFilters(body);
        if (body.pages !== undefined && body.pages > ADB_MAX_PAGES) {
          throw tooBig('pages', ADB_MAX_PAGES);
        }
        job = await this.jobs.enqueue(
          'ingest',
          'sync-adb',
          { trigger: 'operator', ...pages, refreshProfiles: body.refreshProfiles },
          options,
        );
        break;
      case 'ebrd':
        refuseWorldBankFilters(body);
        if (body.pages !== undefined) {
          throw unsupported('pages', 'The EBRD listing is read whole.');
        }
        job = await this.jobs.enqueue(
          'ingest',
          'sync-ebrd',
          { trigger: 'operator', refreshProfiles: body.refreshProfiles },
          options,
        );
        break;
      case 'aiib':
        refuseWorldBankFilters(body);
        if (body.pages !== undefined) {
          throw unsupported('pages', 'The AIIB register is read as one static file.');
        }
        if (body.refreshProfiles) {
          throw unsupported('refreshProfiles', 'AIIB has no notice profile page to refresh.');
        }
        job = await this.jobs.enqueue('ingest', 'sync-aiib', { trigger: 'operator' }, options);
        break;
    }
    return this.accepted([job], actor, 'sync.trigger', {
      source: body.source,
      pages: body.pages ?? null,
      country: body.country ?? null,
      methodCode: body.methodCode ?? null,
      rows: body.rows ?? null,
      refreshProfiles: body.refreshProfiles,
    });
  }

  async backfill(body: BackfillActionBody, actor: ConsoleActor): Promise<JobAccepted> {
    if (!this.settings.backfillEnabled) {
      throw new AppError('feature_disabled', 409, 'The archive backfill is switched off.');
    }
    if (body.pages !== undefined && body.pages > BACKFILL_MAX_PAGES) {
      throw tooBig('pages', BACKFILL_MAX_PAGES);
    }
    if (
      body.partitionKey !== undefined &&
      (await this.lookup.findPartition(body.partitionKey)) === null
    ) {
      throw new AppError(
        'unknown_partition',
        404,
        `The partition "${body.partitionKey}" does not exist.`,
      );
    }
    const job = await this.jobs.enqueue(
      'ingest',
      'backfill-slice',
      {
        ...(body.partitionKey === undefined ? {} : { partitionId: body.partitionKey }),
        ...(body.pages === undefined ? {} : { pages: body.pages }),
        ...(body.rows === undefined ? {} : { rows: body.rows }),
      },
      { requestId: actor.requestId },
    );
    return this.accepted([job], actor, 'backfill.trigger', {
      partition: body.partitionKey ?? null,
      pages: body.pages ?? null,
      rows: body.rows ?? null,
    });
  }

  /** One job per step, all validated before any is queued. */
  async enrich(body: EnrichActionBody, actor: ConsoleActor): Promise<JobAccepted> {
    for (const step of body.steps) {
      if (body.limit !== undefined && body.limit > ENRICH_STEP_LIMITS[step]) {
        throw tooBig('limit', ENRICH_STEP_LIMITS[step]);
      }
    }
    const input = body.limit === undefined ? {} : { limit: body.limit };
    const options = { requestId: actor.requestId };
    const jobs: EnqueuedJob[] = [];
    for (const step of body.steps) {
      jobs.push(await this.jobs.enqueue('enrich', ENRICH_STEP_JOBS[step], input, options));
    }
    return this.accepted(jobs, actor, 'enrichment.trigger', { steps: [...body.steps] });
  }

  /** One notice at the requested depth, or the next batch of open focus notices. */
  async extract(body: ExtractActionBody, actor: ConsoleActor): Promise<JobAccepted> {
    const modelLayers = (body.layers ?? []).filter((layer) => layer !== 'L1');
    if (modelLayers.length > 0 && !this.settings.modelAvailable) {
      throw new AppError('feature_disabled', 409, 'L2 and L3 need a model key; only L1 can run.');
    }
    const options = { requestId: actor.requestId };
    let job: EnqueuedJob;
    if (body.noticeId !== undefined) {
      if (!(await this.lookup.noticeExists(body.noticeId))) {
        throw new AppError('not_found', 404, `The notice "${body.noticeId}" does not exist.`);
      }
      const layers = body.layers ?? [...defaultLayers(this.settings.modelAvailable)];
      job = await this.jobs.enqueue(
        'extract',
        'extract-notice',
        { noticeId: body.noticeId, layers, force: body.force, reason: 'operator' },
        options,
      );
    } else {
      if (body.limit !== undefined && body.limit > EXTRACT_SWEEP_MAX) {
        throw tooBig('limit', EXTRACT_SWEEP_MAX);
      }
      job = await this.jobs.enqueue(
        'extract',
        'extract-pending',
        {
          force: body.force,
          ...(body.limit === undefined ? {} : { limit: body.limit }),
          ...(body.layers === undefined ? {} : { layers: body.layers }),
        },
        options,
      );
    }
    return this.accepted([job], actor, 'extraction.trigger', {
      noticeId: body.noticeId ?? null,
      layers: body.layers === undefined ? null : [...body.layers],
      force: body.force,
    });
  }

  async sourceLogos(actor: ConsoleActor): Promise<JobAccepted> {
    const job = await this.jobs.enqueue(
      'ingest',
      'refresh-source-logos',
      {},
      { requestId: actor.requestId },
    );
    return this.accepted([job], actor, 'logos.trigger', {});
  }

  private accepted(
    jobs: readonly EnqueuedJob[],
    actor: ConsoleActor,
    action: string,
    facts: JsonObject,
  ): Promise<JobAccepted> {
    return acceptJobs(this.audit, jobs, actor, action, facts);
  }
}
