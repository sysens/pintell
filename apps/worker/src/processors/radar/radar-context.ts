import { isrReportSchema, type IsrReport } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import {
  awardBidders,
  contractAwards,
  fxRates,
  noticeEstimates,
  notices,
  panelCases,
  projectDocuments,
  projectIsrReports,
} from '@pintell/db/schema';
import type {
  FxRate,
  NoticeEstimate,
  PanelCase,
  PanelDocument,
  PeerShare,
} from '@pintell/domain/radar';
import { and, desc, eq, ilike, inArray, isNotNull, max, sql } from 'drizzle-orm';

/** The supporting data a radar run reads besides notices and awards. */

export const ISR_DOC_TYPE = 'Implementation Status and Results Report';

export interface IsrDocument {
  readonly id: string;
  readonly textUrl: string;
  readonly pdfUrl: string | null;
  readonly docDate: string | null;
}

/** The project's latest ISRs with a text version, newest first. */
export async function readIsrDocuments(
  db: Database,
  projectId: string,
  limit: number,
): Promise<IsrDocument[]> {
  const rows = await db
    .select({
      id: projectDocuments.id,
      textUrl: projectDocuments.textUrl,
      pdfUrl: projectDocuments.pdfUrl,
      docDate: projectDocuments.docDate,
    })
    .from(projectDocuments)
    .where(
      and(
        eq(projectDocuments.projectId, projectId),
        eq(projectDocuments.docType, ISR_DOC_TYPE),
        isNotNull(projectDocuments.textUrl),
      ),
    )
    .orderBy(desc(projectDocuments.docDate))
    .limit(limit);
  return rows.flatMap((row) => (row.textUrl === null ? [] : [{ ...row, textUrl: row.textUrl }]));
}

export interface StoredIsr {
  readonly documentId: string;
  readonly status: 'parsed' | 'failed' | 'not_isr';
  readonly report: IsrReport | null;
  readonly fetchedAt: Date;
  readonly parserVersion: number;
}

export async function readStoredIsrs(db: Database, projectId: string): Promise<StoredIsr[]> {
  const rows = await db
    .select({
      documentId: projectIsrReports.documentId,
      status: projectIsrReports.status,
      report: projectIsrReports.report,
      fetchedAt: projectIsrReports.fetchedAt,
      parserVersion: projectIsrReports.parserVersion,
      archivedOn: projectIsrReports.archivedOn,
    })
    .from(projectIsrReports)
    .where(eq(projectIsrReports.projectId, projectId))
    .orderBy(desc(projectIsrReports.archivedOn));
  return rows.map((row) => ({
    ...row,
    // A report an older release stored that no longer validates is read as missing.
    report: row.report === null ? null : (isrReportSchema.safeParse(row.report).data ?? null),
  }));
}

/** The Panel's whole register (about 200 cases): a case may name the project by its name only. */
export async function readPanelCases(
  db: Database,
): Promise<{ cases: PanelCase[] | null; fetchedAt: string | null }> {
  const [[latest], rows] = await Promise.all([
    db.select({ fetchedAt: max(panelCases.fetchedAt) }).from(panelCases),
    db
      .select({
        id: panelCases.id,
        title: panelCases.title,
        country: panelCases.country,
        year: panelCases.year,
        stage: panelCases.stage,
        url: panelCases.url,
        projectIds: panelCases.projectIds,
      })
      .from(panelCases),
  ]);
  const fetchedAt = latest?.fetchedAt ?? null;
  return {
    cases: fetchedAt === null ? null : rows,
    fetchedAt: fetchedAt?.toISOString() ?? null,
  };
}

/**
 * The project's documents the Bank's Documents & Reports types as Inspection
 * Panel ones ("Inspection Panel Notice of Registration", "… Report and
 * Recommendation"), as TenderRadar searched them; the feed lists every
 * document of a project, so no other source is asked.
 */
export async function readPanelDocuments(
  db: Database,
  projectId: string,
): Promise<PanelDocument[]> {
  const rows = await db
    .select({
      id: projectDocuments.id,
      title: projectDocuments.title,
      docType: projectDocuments.docType,
      docDate: projectDocuments.docDate,
      url: sql<string | null>`coalesce(${projectDocuments.pdfUrl}, ${projectDocuments.url})`,
    })
    .from(projectDocuments)
    .where(
      and(
        eq(projectDocuments.projectId, projectId),
        ilike(projectDocuments.docType, '%inspection panel%'),
      ),
    )
    .orderBy(desc(projectDocuments.docDate));
  return rows.flatMap((row) => (row.docType === null ? [] : [{ ...row, docType: row.docType }]));
}

export async function readEstimates(
  db: Database,
  noticeIds: readonly string[],
): Promise<Map<string, NoticeEstimate>> {
  if (noticeIds.length === 0) {
    return new Map();
  }
  const rows = await db
    .select()
    .from(noticeEstimates)
    .where(inArray(noticeEstimates.noticeId, [...noticeIds]));
  return new Map(
    rows.map((row) => [row.noticeId, { amount: Number(row.amount), currency: row.currency }]),
  );
}

export interface FxRow {
  readonly currency: string;
  readonly date: string;
  readonly unitsPerUsd: number;
}

export async function readFxRates(db: Database, currencies: readonly string[]): Promise<FxRow[]> {
  if (currencies.length === 0) {
    return [];
  }
  const rows = await db
    .select({
      currency: fxRates.currency,
      date: fxRates.rateDate,
      unitsPerUsd: fxRates.unitsPerUsd,
    })
    .from(fxRates)
    .where(inArray(fxRates.currency, [...currencies]));
  return rows.map((row) => ({ ...row, unitsPerUsd: Number(row.unitsPerUsd) }));
}

/**
 * US dollars per unit nearest `date`: the latest rate on or before it, else
 * the earliest after it, with the day it is for. Daily rates start in August
 * 2026 and earlier ones exist only where `backfill-fx` added them, so an
 * older award may get a later rate: the US$ 100k and 1m thresholds are
 * orders of magnitude a year's drift does not move, and the checks that
 * compare prices a few per cent apart refuse a rate that far from the award
 * (domain radar/fx.ts).
 */
export function usdRateFrom(
  rows: readonly FxRow[],
): (currency: string, date: string) => FxRate | null {
  const byCurrency = new Map<string, FxRow[]>();
  for (const row of rows) {
    byCurrency.set(row.currency, [...(byCurrency.get(row.currency) ?? []), row]);
  }
  for (const list of byCurrency.values()) {
    list.sort((left, right) => left.date.localeCompare(right.date));
  }
  return (currency, date) => {
    const list = byCurrency.get(currency.toUpperCase());
    if (list === undefined || list.length === 0) {
      return null;
    }
    const before = list.filter((row) => row.date <= date).at(-1) ?? list[0];
    return before === undefined || before.unitsPerUsd <= 0
      ? null
      : { usdPerUnit: 1 / before.unitsPerUsd, date: before.date };
  };
}

/** Price-based methods: where a rejected bid is a judgement on price and paperwork, not on a proposal's quality. */
const PRICED = ['RFB', 'RFQ', 'RFP', 'ICB', 'NCB', 'SHOP'];

export interface PeerShares {
  readonly singleBid: Map<string, PeerShare>;
  readonly massRejection: Map<string, PeerShare>;
}

/**
 * Each country's World Bank baselines a buyer's own shares are compared
 * with: competitive awards naming a single bidder, and price-based awards
 * that rejected three in five of four or more bids.
 */
export async function readPeerShares(db: Database): Promise<PeerShares> {
  const counts = db
    .select({
      noticeId: awardBidders.noticeId,
      bids: sql<number>`count(distinct lower(${awardBidders.name}))`.as('bids'),
      rejected:
        sql<number>`count(distinct lower(${awardBidders.name})) filter (where ${awardBidders.role} = 'rejected')`.as(
          'rejected',
        ),
    })
    .from(awardBidders)
    .groupBy(awardBidders.noticeId)
    .as('counts');
  const priced = sql`${notices.procurementMethodCode} in (${sql.join(
    PRICED.map((code) => sql`${code}`),
    sql`, `,
  )})`;
  const rows = await db
    .select({
      country: notices.country,
      awards: sql<number>`count(*)::int`,
      single: sql<number>`count(*) filter (where ${counts.bids} = 1)::int`,
      priced: sql<number>`count(*) filter (where ${priced})::int`,
      mass: sql<number>`count(*) filter (where ${priced} and ${counts.bids} >= 4 and ${counts.rejected} * 5 >= ${counts.bids} * 3)::int`,
    })
    .from(contractAwards)
    .innerJoin(notices, eq(notices.id, contractAwards.noticeId))
    .innerJoin(counts, eq(counts.noticeId, contractAwards.noticeId))
    .where(
      and(
        eq(notices.source, 'worldbank'),
        inArray(notices.procurementMethodCode, [...PRICED, 'QCBS', 'QBS', 'FBS', 'LCS']),
      ),
    )
    .groupBy(notices.country);
  const share = (part: number, whole: number): PeerShare => ({
    share: whole === 0 ? 0 : part / whole,
    sample: whole,
  });
  const known = rows.flatMap((row) =>
    row.country === null ? [] : [{ ...row, country: row.country }],
  );
  return {
    singleBid: new Map(
      known
        .filter((row) => row.awards > 0)
        .map((row) => [row.country, share(row.single, row.awards)]),
    ),
    massRejection: new Map(
      known
        .filter((row) => row.priced > 0)
        .map((row) => [row.country, share(row.mass, row.priced)]),
    ),
  };
}
