import { Inject, Injectable } from '@nestjs/common';
import { CLASSIFY_RULE_THRESHOLD } from '@pintell/ai/enrichment';
import {
  type ClassificationCoverage,
  type ClassificationReport,
  type ClassifyActionBody,
  type ClassifyScope,
  type HarvestActionBody,
  type HarvestReport,
  type JobAccepted,
  type PruneActionBody,
  pruneResultSchema,
  UNOPENED_ARCHIVE_PREFIX,
} from '@pintell/contracts';
import { groupCountries } from '@pintell/domain/tenders';
import type { SQL } from 'drizzle-orm';

import { AppError } from '../../../common/errors/app-error.js';
import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { JobsService } from '../../../infrastructure/queue/jobs.service.js';
import { JobStatusService } from '../operations/job-status.service.js';
import { activeNoticeCondition } from '../pipeline/compliance-status.repository.js';
import type { ConsoleActor } from '../shared/actor.js';
import { type ConsoleSettings, InjectConsoleSettings } from '../shared/console-settings.js';
import { conflict, invalidField } from '../shared/errors.js';
import { safeHttpUrl } from '../shared/sql.js';
import {
  type Bucket,
  type ClassificationTotals,
  CoverageRepository,
  type HarvestFailureRow,
  type HarvestTotals,
} from './coverage.repository.js';
import type { AuditWriter, JobProducer } from './ingestion.service.js';
import { acceptJobs } from './job-audit.js';

const RECENT_FAILURES = 10;
const MAX_ERROR_CHARS = 500;

export type CoverageStore = Pick<
  CoverageRepository,
  | 'harvestTotals'
  | 'harvestByKind'
  | 'recentHarvestFailures'
  | 'classificationTotals'
  | 'byCategory'
  | 'bySource'
>;
export type JobReader = Pick<JobStatusService<void>, 'snapshot'>;

const facets = <Value extends string>(buckets: readonly Bucket<Value>[]) =>
  buckets.map((bucket) => ({ value: bucket.value, count: bucket.count, label: null }));

/** Legacy `corpus_report`: of the links tried, how many produced a readable document. */
export function harvestReport(
  totals: HarvestTotals,
  byKind: readonly Bucket<HarvestReport['byKind'][number]['value']>[],
  failures: readonly HarvestFailureRow[],
  now: Date,
): Omit<HarvestReport, 'scheduled'> {
  const attempted = Math.max(0, totals.total - totals.pending);
  return {
    checkedAt: now.toISOString(),
    ...totals,
    attempted,
    reachableRate: attempted === 0 ? null : Math.round((totals.fetched / attempted) * 1000) / 1000,
    averageChars: totals.averageChars === null ? null : Math.round(totals.averageChars),
    byKind: facets(byKind),
    recentFailures: failures.map((row) => ({
      documentId: row.id,
      url: safeHttpUrl(row.url),
      kind: row.kind,
      status: row.status,
      httpStatus: row.httpStatus,
      attempts: Math.max(0, row.attempts),
      lastError: row.lastError === null ? null : row.lastError.slice(0, MAX_ERROR_CHARS),
      unopenedArchive:
        row.status === 'no_text' && (row.lastError?.startsWith(UNOPENED_ARCHIVE_PREFIX) ?? false),
      lastAttemptAt: row.lastAttemptAt?.toISOString() ?? null,
      nextAttemptAt: row.nextAttemptAt?.toISOString() ?? null,
    })),
  };
}

/** The notices a classification job reads: a scope, or exactly the named ones. */
function classifyTarget(
  body: ClassifyActionBody,
): { readonly noticeIds: string[] } | { readonly scope: Exclude<ClassifyScope, 'selected'> } {
  if (body.scope !== 'selected') {
    return { scope: body.scope };
  }
  if (body.noticeIds === undefined) {
    throw invalidField('noticeIds', 'required', 'Name the notices to classify.');
  }
  return { noticeIds: body.noticeIds };
}

export function classificationCoverage(
  totals: ClassificationTotals,
  byCategory: readonly Bucket<ClassificationCoverage['byCategory'][number]['value']>[],
  bySource: readonly Bucket<ClassificationCoverage['bySource'][number]['value']>[],
): ClassificationCoverage {
  return { ...totals, byCategory: facets(byCategory), bySource: facets(bySource) };
}

/**
 * Pipeline maintenance from the console (legacy management commands): the
 * out-of-scope prune (L-07), harvest runs and their coverage
 * (`harvest_documents`), classification runs and coverage (`enrich_tenders`).
 */
@Injectable()
export class MaintenanceService {
  constructor(
    @Inject(JobsService) private readonly jobs: JobProducer,
    @Inject(AuditService) private readonly audit: AuditWriter,
    @Inject(JobStatusService) private readonly status: JobReader,
    @Inject(CoverageRepository) private readonly coverage: CoverageStore,
    @InjectConsoleSettings() private readonly settings: ConsoleSettings,
  ) {}

  /**
   * A dry run, or the deletion it listed. The worker refuses too, but an
   * operator learns here, before anything is queued, that pruning without
   * focus-only ingestion would be undone by the next sync.
   */
  async prune(body: PruneActionBody, actor: ConsoleActor): Promise<JobAccepted> {
    if (!this.settings.focusOnly) {
      throw new AppError(
        'feature_disabled',
        409,
        'Pruning needs focus-only ingestion (INGEST_FOCUS_ONLY): the next sync would restore it.',
      );
    }
    if (body.apply) {
      await this.#assertDryRun(body.dryRunJobId);
    }
    const job = await this.jobs.enqueue(
      'maintenance',
      'prune-out-of-scope',
      { apply: body.apply, keepBlobs: body.keepBlobs },
      { requestId: actor.requestId },
    );
    return acceptJobs(this.audit, [job], actor, body.apply ? 'prune.apply' : 'prune.dry_run', {
      apply: body.apply,
      keepBlobs: body.keepBlobs,
      dryRunJobId: body.dryRunJobId ?? null,
      group: this.settings.focusGroup,
    });
  }

  async harvest(body: HarvestActionBody, actor: ConsoleActor): Promise<JobAccepted> {
    const job = await this.jobs.enqueue(
      'harvest',
      'discover-links',
      {
        mode: body.mode,
        ...(body.discoverLimit === undefined ? {} : { limit: body.discoverLimit }),
        ...(body.fetchLimit === undefined ? {} : { fetchLimit: body.fetchLimit }),
      },
      { requestId: actor.requestId },
    );
    return acceptJobs(this.audit, [job], actor, 'harvest.trigger', {
      mode: body.mode,
      discoverLimit: body.discoverLimit ?? null,
      fetchLimit: body.fetchLimit ?? null,
    });
  }

  async classify(body: ClassifyActionBody, actor: ConsoleActor): Promise<JobAccepted> {
    const job = await this.jobs.enqueue(
      'enrich',
      'classify',
      {
        ...classifyTarget(body),
        ...(body.limit === undefined ? {} : { limit: body.limit }),
        rulesOnly: body.rulesOnly,
        continueUntilDone: body.scope !== 'selected' && body.continueUntilDone,
      },
      { requestId: actor.requestId },
    );
    return acceptJobs(this.audit, [job], actor, 'classification.trigger', {
      scope: body.scope,
      limit: body.limit ?? null,
      rulesOnly: body.rulesOnly,
      continueUntilDone: body.continueUntilDone,
      notices: body.noticeIds?.length ?? null,
    });
  }

  async harvestReport(now: Date = new Date()): Promise<HarvestReport> {
    const [totals, byKind, failures] = await Promise.all([
      this.coverage.harvestTotals(now),
      this.coverage.harvestByKind(),
      this.coverage.recentHarvestFailures(RECENT_FAILURES),
    ]);
    return {
      ...harvestReport(totals, byKind, failures, now),
      scheduled: this.settings.harvestEnabled,
    };
  }

  async classificationReport(now: Date = new Date()): Promise<ClassificationReport> {
    const focus = activeNoticeCondition(now, groupCountries(this.settings.focusGroup));
    const [focusCoverage, archiveCoverage] = await Promise.all([
      this.#coverage(focus),
      this.#coverage(undefined),
    ]);
    return {
      checkedAt: now.toISOString(),
      modelAvailable: this.settings.modelAvailable,
      aiEnabled: this.settings.aiClassifyEnabled,
      ruleThreshold: CLASSIFY_RULE_THRESHOLD,
      focus: focusCoverage,
      archive: archiveCoverage,
    };
  }

  async #coverage(condition: SQL | undefined): Promise<ClassificationCoverage> {
    const [totals, byCategory, bySource] = await Promise.all([
      this.coverage.classificationTotals(condition, CLASSIFY_RULE_THRESHOLD),
      this.coverage.byCategory(condition),
      this.coverage.bySource(condition),
    ]);
    return classificationCoverage(totals, byCategory, bySource);
  }

  /** Nothing is deleted that an operator was not first shown in a finished dry run. */
  async #assertDryRun(jobId: string | undefined): Promise<void> {
    const job = jobId === undefined ? null : await this.status.snapshot('maintenance', jobId);
    if (job?.name !== 'prune-out-of-scope') {
      throw new AppError('not_found', 404, 'That dry run is gone; run a new one first.');
    }
    if (job.state !== 'completed') {
      throw conflict('The dry run has not finished yet.');
    }
    const report = pruneResultSchema.safeParse(job.result);
    if (!report.success || 'refused' in report.data || !report.data.dryRun) {
      throw conflict('That job is not a completed prune dry run.');
    }
  }
}
