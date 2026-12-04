import { Injectable } from '@nestjs/common';
import type { DatabaseHandle } from '@pintell/db';
import {
  mirrorState,
  noticeRadars,
  notices,
  notifications,
  panelCases,
  projectIsrReports,
  projectRadars,
  radarSweeps,
  sanctionsEntries,
} from '@pintell/db/schema';
import type { ListingRow } from '@pintell/domain/radar';
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, max, ne, or, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { countAll } from '../shared/sql.js';

/** The feed the mirror reads (docs/MIRROR.md), one `mirror_state` row. */
const MIRROR_ID = 'ifi';
const ALERT_TYPE = 'radar_signal';

/** The notices the radar covers: World Bank, not withdrawn upstream (the worker's filter). */
const LIVE_WORLD_BANK = and(eq(notices.source, 'worldbank'), isNull(notices.upstreamDeletedAt));

export interface SweepRow {
  readonly startedAt: Date;
  readonly queued: number;
  readonly panelRefreshed: boolean;
}

export interface CoverageRow {
  readonly total: number;
  readonly current: number;
  readonly outdated: number;
  readonly missing: number;
}

export interface IsrProblemRow {
  readonly documentId: string;
  readonly projectId: string;
  readonly status: 'failed' | 'not_isr';
  readonly error: string | null;
  readonly fetchedAt: Date;
}

export interface SanctionListState {
  readonly rows: ListingRow[];
  readonly mirror: { cursorMode: string | null; caughtUpAt: Date | null } | null;
}

/** What the tender radar has stored (docs/RADAR.md), read for the operator console. Read-only. */
@Injectable()
export class RadarStatusRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async lastSweep(): Promise<SweepRow | null> {
    const [row] = await this.database.db
      .select({
        startedAt: radarSweeps.startedAt,
        queued: radarSweeps.queued,
        panelRefreshed: radarSweeps.panelRefreshed,
      })
      .from(radarSweeps)
      .orderBy(desc(radarSweeps.startedAt))
      .limit(1);
    return row ?? null;
  }

  async noticeCoverage(rulesVersion: number): Promise<CoverageRow> {
    const [row] = await this.database.db
      .select({
        total: countAll(),
        current: countAll(eq(noticeRadars.rulesVersion, rulesVersion)),
        outdated: countAll(ne(noticeRadars.rulesVersion, rulesVersion)),
        missing: countAll(isNull(noticeRadars.noticeId)),
      })
      .from(notices)
      .leftJoin(noticeRadars, eq(noticeRadars.noticeId, notices.id))
      .where(LIVE_WORLD_BANK);
    return row ?? { total: 0, current: 0, outdated: 0, missing: 0 };
  }

  /**
   * The projects the daily sweep visits (the worker's `worldBankProjectIds`)
   * against their stored radars; `behind` counts those not computed since
   * `since`, the last sweep's start, and is zero without one.
   */
  async projectCoverage(
    rulesVersion: number,
    since: Date | null,
  ): Promise<CoverageRow & { readonly behind: number }> {
    const visited = this.database.db
      .selectDistinct({ projectId: notices.projectId })
      .from(notices)
      .where(and(LIVE_WORLD_BANK, isNotNull(notices.projectId)))
      .as('visited');
    const behind =
      since === null
        ? sql<number>`0`.mapWith(Number)
        : countAll(or(isNull(projectRadars.computedAt), lt(projectRadars.computedAt, since)));
    const [row] = await this.database.db
      .select({
        total: countAll(),
        current: countAll(eq(projectRadars.rulesVersion, rulesVersion)),
        outdated: countAll(ne(projectRadars.rulesVersion, rulesVersion)),
        missing: countAll(isNull(projectRadars.projectId)),
        behind,
      })
      .from(visited)
      .leftJoin(projectRadars, eq(projectRadars.projectId, visited.projectId));
    return row ?? { total: 0, current: 0, outdated: 0, missing: 0, behind: 0 };
  }

  async isrCounts(): Promise<{ parsed: number; failed: number; notIsr: number }> {
    const [row] = await this.database.db
      .select({
        parsed: countAll(eq(projectIsrReports.status, 'parsed')),
        failed: countAll(eq(projectIsrReports.status, 'failed')),
        notIsr: countAll(eq(projectIsrReports.status, 'not_isr')),
      })
      .from(projectIsrReports);
    return row ?? { parsed: 0, failed: 0, notIsr: 0 };
  }

  /** ISRs that could not be fetched or read as a report, newest first. */
  async isrProblems(limit: number): Promise<IsrProblemRow[]> {
    const rows = await this.database.db
      .select({
        documentId: projectIsrReports.documentId,
        projectId: projectIsrReports.projectId,
        status: projectIsrReports.status,
        error: projectIsrReports.error,
        fetchedAt: projectIsrReports.fetchedAt,
      })
      .from(projectIsrReports)
      .where(inArray(projectIsrReports.status, ['failed', 'not_isr']))
      .orderBy(desc(projectIsrReports.fetchedAt), desc(projectIsrReports.documentId))
      .limit(limit);
    return rows.flatMap((row) => (row.status === 'parsed' ? [] : [{ ...row, status: row.status }]));
  }

  /** The debarment list as the radar dates it: every row's listing key and stamp, and the mirror. */
  async sanctionList(): Promise<SanctionListState> {
    const [rows, [mirror]] = await Promise.all([
      this.database.db
        .select({
          source: sanctionsEntries.source,
          nameKey: sanctionsEntries.nameKey,
          sanctionedBy: sanctionsEntries.sanctionedBy,
          from: sanctionsEntries.fromDate,
          until: sanctionsEntries.untilDate,
          fetchedAt: sanctionsEntries.fetchedAt,
        })
        .from(sanctionsEntries),
      this.database.db
        .select({ cursorMode: mirrorState.cursorMode, caughtUpAt: mirrorState.caughtUpAt })
        .from(mirrorState)
        .where(eq(mirrorState.id, MIRROR_ID)),
    ]);
    return { rows, mirror: mirror ?? null };
  }

  async panel(): Promise<{ fetchedAt: Date | null; cases: number }> {
    const [row] = await this.database.db
      .select({ fetchedAt: max(panelCases.fetchedAt), cases: countAll() })
      .from(panelCases);
    return row ?? { fetchedAt: null, cases: 0 };
  }

  /** `radar_signal` notifications written since `since`: rows, tenders and organizations. */
  async alerts(
    since: Date,
  ): Promise<{ notifications: number; tenders: number; organizations: number }> {
    const [row] = await this.database.db
      .select({
        notifications: countAll(),
        tenders: sql<number>`count(distinct ${notifications.payload}->>'noticeId')`.mapWith(Number),
        organizations: sql<number>`count(distinct ${notifications.organizationId})`.mapWith(Number),
      })
      .from(notifications)
      .where(and(eq(notifications.type, ALERT_TYPE), gte(notifications.createdAt, since)));
    return row ?? { notifications: 0, tenders: 0, organizations: 0 };
  }
}
