import {
  isrReportSchema,
  radarResultSchema,
  radarSourcesSchema,
  type IsrReport,
  type RadarResult,
  type RadarSeverity,
  type RadarSources,
} from '@pintell/contracts';
import type { Database } from '@pintell/db';
import {
  noticeEstimates,
  noticeRadars,
  notices,
  panelCases,
  projectIsrReports,
  projectRadars,
  radarSweeps,
} from '@pintell/db/schema';
import type { NoticeEstimate, PanelCase } from '@pintell/domain/radar';
import { and, eq, isNotNull, isNull, lt, max, or } from 'drizzle-orm';

const results = radarResultSchema.array();

export interface NoticeRadarRow {
  readonly noticeId: string;
  readonly projectId: string | null;
  readonly results: readonly RadarResult[];
  readonly topSeverity: RadarSeverity | null;
}

/** JSONB is validated on write: a result the API could not serve is never stored. */
export async function saveNoticeRadars(
  db: Database,
  rows: readonly NoticeRadarRow[],
  rulesVersion: number,
  computedAt: Date,
): Promise<void> {
  for (const row of rows) {
    const values = { ...row, results: results.parse(row.results), rulesVersion, computedAt };
    await db
      .insert(noticeRadars)
      .values(values)
      .onConflictDoUpdate({
        target: noticeRadars.noticeId,
        set: {
          projectId: values.projectId,
          results: values.results,
          topSeverity: values.topSeverity,
          rulesVersion,
          computedAt,
        },
      });
  }
}

export async function saveProjectRadars(
  db: Database,
  row: {
    readonly projectId: string;
    readonly results: readonly RadarResult[];
    readonly sources: RadarSources;
  },
  rulesVersion: number,
  computedAt: Date,
): Promise<void> {
  const values = {
    projectId: row.projectId,
    results: results.parse(row.results),
    sources: radarSourcesSchema.parse(row.sources),
    rulesVersion,
    computedAt,
  };
  await db
    .insert(projectRadars)
    .values(values)
    .onConflictDoUpdate({
      target: projectRadars.projectId,
      set: { results: values.results, sources: values.sources, rulesVersion, computedAt },
    });
}

export interface IsrWrite {
  readonly documentId: string;
  readonly projectId: string;
  readonly status: 'parsed' | 'failed' | 'not_isr';
  readonly report: IsrReport | null;
  readonly error: string | null;
  readonly parserVersion: number;
  readonly fetchedAt: Date;
}

export async function saveIsr(db: Database, row: IsrWrite): Promise<void> {
  const report = row.report === null ? null : isrReportSchema.parse(row.report);
  const values = { ...row, report, archivedOn: report?.archivedOn ?? null };
  await db
    .insert(projectIsrReports)
    .values(values)
    .onConflictDoUpdate({
      target: projectIsrReports.documentId,
      set: {
        status: values.status,
        report,
        archivedOn: values.archivedOn,
        error: values.error,
        parserVersion: values.parserVersion,
        fetchedAt: values.fetchedAt,
      },
    });
}

/** The caller passes only notices Pintell holds: the key references `notices`. */
export async function saveEstimates(
  db: Database,
  rows: readonly (NoticeEstimate & { readonly noticeId: string })[],
  fetchedAt: Date,
): Promise<void> {
  for (const row of rows) {
    const values = {
      noticeId: row.noticeId,
      amount: row.amount.toFixed(2),
      currency: row.currency,
      fetchedAt,
    };
    await db
      .insert(noticeEstimates)
      .values(values)
      .onConflictDoUpdate({
        target: noticeEstimates.noticeId,
        set: { amount: values.amount, currency: values.currency, fetchedAt },
      });
  }
}

/** The register is replaced whole: a case the Panel removed leaves with the next refresh. */
export async function replacePanelCases(
  db: Database,
  cases: readonly PanelCase[],
  fetchedAt: Date,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(panelCases);
    for (const item of cases) {
      await tx.insert(panelCases).values({ ...item, projectIds: [...item.projectIds], fetchedAt });
    }
  });
}

/** Every World Bank project that has a live notice: what the daily sweep visits. */
export async function worldBankProjectIds(db: Database): Promise<string[]> {
  const rows = await db
    .selectDistinct({ projectId: notices.projectId })
    .from(notices)
    .where(
      and(
        eq(notices.source, 'worldbank'),
        isNotNull(notices.projectId),
        isNull(notices.upstreamDeletedAt),
      ),
    );
  return rows.flatMap((row) => (row.projectId === null ? [] : [row.projectId]));
}

/**
 * World Bank notices without a project whose radar is missing or was computed
 * under older rules. A project's run covers its own notices; these are left to
 * the mirror's follow-ups, which see only notices written since, so after a
 * rules change the sweep queues them itself.
 */
export async function unprojectedNoticesDue(db: Database, rulesVersion: number): Promise<string[]> {
  const rows = await db
    .select({ id: notices.id })
    .from(notices)
    .leftJoin(noticeRadars, eq(noticeRadars.noticeId, notices.id))
    .where(
      and(
        eq(notices.source, 'worldbank'),
        isNull(notices.projectId),
        isNull(notices.upstreamDeletedAt),
        or(isNull(noticeRadars.noticeId), lt(noticeRadars.rulesVersion, rulesVersion)),
      ),
    )
    .orderBy(notices.id);
  return rows.map((row) => row.id);
}

/**
 * Whether any stored radar was computed under older rules than these: the
 * first such row answers, so a rules change is seen without reading the tables.
 */
export async function hasStaleRadars(db: Database, rulesVersion: number): Promise<boolean> {
  const [project] = await db
    .select({ id: projectRadars.projectId })
    .from(projectRadars)
    .where(lt(projectRadars.rulesVersion, rulesVersion))
    .limit(1);
  if (project !== undefined) {
    return true;
  }
  const [notice] = await db
    .select({ id: noticeRadars.noticeId })
    .from(noticeRadars)
    .where(lt(noticeRadars.rulesVersion, rulesVersion))
    .limit(1);
  return notice !== undefined;
}

/** Logs one sweep after its projects are queued, for the operator console. */
export async function recordSweep(
  db: Database,
  sweep: { readonly startedAt: Date; readonly queued: number; readonly panelRefreshed: boolean },
): Promise<void> {
  await db.insert(radarSweeps).values(sweep);
}

/** When the Inspection Panel register was last replaced; null while none is held. */
export async function panelFetchedAt(db: Database): Promise<Date | null> {
  const [row] = await db.select({ fetchedAt: max(panelCases.fetchedAt) }).from(panelCases);
  return row?.fetchedAt ?? null;
}
