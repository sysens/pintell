import { Inject, Injectable } from '@nestjs/common';
import {
  type ConsoleRadarStatus,
  RADAR_PANEL_STALE_DAYS,
  RADAR_RULES_VERSION,
} from '@pintell/contracts';
import {
  LIST_FRESH_DAYS,
  listConfirmedAt,
  listFreshness,
  newestPerListing,
} from '@pintell/domain/radar';
import { withTimeout } from '@pintell/server-kit';

import { QUEUES } from '../../../infrastructure/queue/queue-registry.js';
import { isoOrNull } from '../shared/sql.js';
import {
  type FailedJobLike,
  lastSweepDue,
  type RadarFailures,
  radarFailuresSince,
  sweepState,
} from './radar-sweep.js';
import { RadarStatusRepository } from './radar-status.repository.js';

export type RadarStatusStore = Pick<
  RadarStatusRepository,
  | 'lastSweep'
  | 'noticeCoverage'
  | 'projectCoverage'
  | 'isrCounts'
  | 'isrProblems'
  | 'sanctionList'
  | 'panel'
  | 'alerts'
>;

/** The `enrich` queue's failed set, as the `QUEUES` registry provides it. */
export type FailedRadarJobs = Readonly<
  Record<'enrich', { getFailed(start: number, end: number): Promise<FailedJobLike[]> }>
>;

const DAY_MS = 86_400_000;
const ALERT_WINDOW_DAYS = 7;
const ISR_PROBLEMS = 20;
/** Failed `enrich` jobs read per request, newest first; a day of sweep failures fits. */
const FAILED_SCANNED = 200;
const FAILURES_SHOWN = 10;
const QUEUE_TIMEOUT_MS = 3000;

/**
 * `GET /v1/console/radar`: whether the tender risk radar is healthy. Postgres
 * answers everything but the job failures; when Redis does not answer, those
 * are reported unknown rather than failing the screen.
 */
@Injectable()
export class RadarStatusService {
  constructor(
    @Inject(RadarStatusRepository) private readonly repository: RadarStatusStore,
    @Inject(QUEUES) private readonly queues: FailedRadarJobs,
  ) {}

  async status(now: Date = new Date()): Promise<ConsoleRadarStatus> {
    const last = await this.repository.lastSweep();
    const dueAt = lastSweepDue(now);
    const since = last?.startedAt ?? null;
    const [notices, projects, isrCounts, isrProblems, list, panel, alerts, failures] =
      await Promise.all([
        this.repository.noticeCoverage(RADAR_RULES_VERSION),
        this.repository.projectCoverage(RADAR_RULES_VERSION, since),
        this.repository.isrCounts(),
        this.repository.isrProblems(ISR_PROBLEMS),
        this.repository.sanctionList(),
        this.repository.panel(),
        this.repository.alerts(new Date(now.getTime() - ALERT_WINDOW_DAYS * DAY_MS)),
        this.failures(since ?? dueAt),
      ]);
    const listings = newestPerListing(list.rows);
    const confirmedAt = listConfirmedAt(listings, list.mirror)?.toISOString() ?? null;
    const freshness = listFreshness(confirmedAt, now.toISOString().slice(0, 10));
    const { behind, ...projectCoverage } = projects;
    return {
      checkedAt: now.toISOString(),
      rulesVersion: RADAR_RULES_VERSION,
      sweep: {
        dueAt: dueAt.toISOString(),
        state: sweepState(since, dueAt, now),
        last:
          last === null
            ? null
            : {
                startedAt: last.startedAt.toISOString(),
                queued: last.queued,
                panelRefreshed: last.panelRefreshed,
              },
        projects: projects.total,
        behind: since === null ? null : behind,
        failed: failures?.failed ?? null,
        failedCapped: failures?.capped ?? false,
        recentFailures: failures?.recent ?? [],
      },
      notices,
      projects: projectCoverage,
      isr: {
        ...isrCounts,
        problems: isrProblems.map((row) => ({
          documentId: row.documentId,
          projectId: row.projectId,
          status: row.status,
          error: row.error,
          fetchedAt: row.fetchedAt.toISOString(),
        })),
      },
      sanctions: {
        confirmedAt,
        listings: listings.length,
        freshDays: LIST_FRESH_DAYS,
        daysLeft: freshness?.daysLeft ?? null,
        stopsOn: freshness?.stopsOn ?? null,
        // No list screens nobody either: the checks report `no_sanctions_list`.
        stale: listings.length === 0 || freshness === null || freshness.stale,
      },
      panel: {
        fetchedAt: isoOrNull(panel.fetchedAt),
        cases: panel.cases,
        stale:
          panel.fetchedAt === null ||
          now.getTime() - panel.fetchedAt.getTime() > RADAR_PANEL_STALE_DAYS * DAY_MS,
      },
      alerts: { windowDays: ALERT_WINDOW_DAYS, ...alerts },
    };
  }

  /** `radar-project` failures since `since`; null when the queue does not answer. */
  private async failures(since: Date): Promise<RadarFailures | null> {
    try {
      const jobs = await withTimeout(
        () => this.queues.enrich.getFailed(0, FAILED_SCANNED - 1),
        QUEUE_TIMEOUT_MS,
        'queue enrich failures',
      );
      return radarFailuresSince(jobs, since, FAILED_SCANNED, FAILURES_SHOWN);
    } catch {
      return null;
    }
  }
}
