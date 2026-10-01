import type { Database } from '@pintell/db';
import { isOpportunityNotice, notices, projects } from '@pintell/db/schema';
import type { JobPayload } from '@pintell/jobs';
import {
  type ProjectScheduleState,
  resolveWorldBankProjectsConfig,
  selectPendingProjects,
} from '@pintell/sources/worldbank';
import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  arrayOverlaps,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  or,
  sql,
} from 'drizzle-orm';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import { DATABASE, WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { focusScope } from '../shared/focus.js';

const DAY_MS = 86_400_000;
/** The payload schema of `sync-project`; ids that cannot pass it are counted, not queued. */
const PROJECT_ID = /^[A-Za-z0-9-]{2,32}$/;

export abstract class ProjectSweepStore {
  /**
   * World Bank project ids on open focus opportunities (legacy
   * `focus_project_ids`) that were never mirrored, newest notice first.
   */
  abstract unmirrored(
    limit: number,
    now: Date,
    members: readonly string[] | null,
  ): Promise<string[]>;
  /** Mirrored projects due a retry or a refresh (the same predicates the selector applies). */
  abstract due(limit: number, now: Date, staleBefore: Date): Promise<ProjectScheduleState[]>;
}

@Injectable()
export class DrizzleProjectSweepStore extends ProjectSweepStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async unmirrored(limit: number, now: Date, members: readonly string[] | null): Promise<string[]> {
    // The same focus test as the rest of the pipeline: the stored country or
    // any of the countries a multi-country notice names.
    const inGroup =
      members === null
        ? undefined
        : or(
            inArray(notices.country, [...members]),
            arrayOverlaps(notices.countries, [...members]),
          );
    const rows = await this.db
      .select({ projectId: notices.projectId })
      .from(notices)
      .where(
        and(
          eq(notices.source, 'worldbank'),
          isOpportunityNotice(),
          gte(notices.deadlineAt, now),
          isNotNull(notices.projectId),
          sql`not exists (select 1 from ${projects} where ${projects.id} = ${notices.projectId})`,
          inGroup,
        ),
      )
      .groupBy(notices.projectId)
      .orderBy(sql`max(${notices.noticeDate}) desc nulls last`)
      .limit(limit);
    return rows.flatMap((row) => (row.projectId === null ? [] : [row.projectId]));
  }

  async due(limit: number, now: Date, staleBefore: Date): Promise<ProjectScheduleState[]> {
    const rows = await this.db
      .select({
        projectId: projects.id,
        errorCount: projects.errorCount,
        nextRetryAt: projects.nextRetryAt,
        fetchedAt: projects.fetchedAt,
      })
      .from(projects)
      .where(
        or(
          and(gt(projects.errorCount, 0), lte(projects.nextRetryAt, now)),
          and(
            eq(projects.errorCount, 0),
            or(isNull(projects.fetchedAt), lt(projects.fetchedAt, staleBefore)),
          ),
        ),
      )
      .orderBy(sql`${projects.fetchedAt} asc nulls first`)
      .limit(limit);
    return rows;
  }
}

/**
 * The project step of the enrichment cycle (L-05): new projects first (a
 * notice a vendor can bid on today but nobody can research yet — open focus
 * opportunities only, as legacy selected them), then failures whose backoff
 * elapsed, then mirrors older than the refresh bound — projects gain
 * documents for years and the ESRS often lands late. Each is queued as its
 * own `sync-project` on the ingest queue, so one slow project never holds the
 * enrich slot.
 */
@Injectable()
export class SyncProjectsHandler {
  readonly #refreshDays: number;

  constructor(
    private readonly store: ProjectSweepStore,
    private readonly jobs: JobProducer,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
  ) {
    this.#refreshDays = resolveWorldBankProjectsConfig(settings.tunables.projects).refreshDays;
  }

  async handle(payload: JobPayload<'sync-projects'>, context: JobContext): Promise<JobResult> {
    const now = this.clock.now();
    const members = focusScope(this.settings.features).members;
    const candidates = await this.store.unmirrored(payload.limit, now, members);
    const mirrored = await this.store.due(
      payload.limit,
      now,
      new Date(now.getTime() - this.#refreshDays * DAY_MS),
    );
    const pending = selectPendingProjects(candidates, mirrored, {
      limit: payload.limit,
      now,
      refreshDays: this.#refreshDays,
    });
    const valid = pending.ids.filter((id) => PROJECT_ID.test(id));
    const queued = await this.jobs.enqueueMany(
      'ingest',
      'sync-project',
      valid.map((projectId) => ({ projectId })),
      { requestId: context.requestId },
    );
    return {
      new: pending.new.length,
      retry: pending.retry.length,
      stale: pending.stale.length,
      queued: queued.filter((job) => !job.deduplicated).length,
      invalidIds: pending.ids.length - valid.length,
    };
  }
}
