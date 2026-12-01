import type { Database } from '@pintell/db';
import { awardBidders, contractAwards, notices, projects } from '@pintell/db/schema';
import type { RadarAward, RadarBidder, RadarNotice, RadarProject } from '@pintell/domain/radar';
import { parseAwardText } from '@pintell/domain/tenders';
import { decodeEntities, htmlToText } from '@pintell/domain/text';
import { and, eq, inArray, isNull } from 'drizzle-orm';

import { awardRows, type AwardBidderRow, type ContractAwardRow } from '../enrich/award-rows.js';

/**
 * The notice, award and project rows the radar reads, as the domain's plain
 * shapes. Only World Bank notices: the radar's rules and award notices are
 * the Bank's.
 */
const NOTICE_COLUMNS = {
  id: notices.id,
  noticeType: notices.noticeType,
  noticeDate: notices.noticeDate,
  deadlineDate: notices.deadlineDate,
  deadlineTime: notices.deadlineTimeRaw,
  methodCode: notices.procurementMethodCode,
  methodName: notices.procurementMethodName,
  procurementGroup: notices.procurementGroup,
  bidReference: notices.bidReference,
  title: notices.title,
  contactEmail: notices.contactEmail,
  bodyHtml: notices.bodyHtml,
  country: notices.country,
  sourceUrl: notices.sourceUrl,
  projectId: notices.projectId,
};

interface NoticeRow {
  readonly id: string;
  readonly noticeType: string | null;
  readonly noticeDate: string | null;
  readonly deadlineDate: string | null;
  readonly deadlineTime: string | null;
  readonly methodCode: string | null;
  readonly methodName: string | null;
  readonly procurementGroup: string | null;
  readonly bidReference: string | null;
  readonly title: string | null;
  readonly contactEmail: string | null;
  readonly bodyHtml: string | null;
  readonly country: string | null;
  readonly sourceUrl: string | null;
  readonly projectId: string | null;
}

const NOTICE_PAGE = 'https://projects.worldbank.org/en/projects-operations/procurement-detail/';

export function toRadarNotice(row: NoticeRow): RadarNotice & { readonly projectId: string | null } {
  return {
    id: row.id,
    noticeType: row.noticeType,
    noticeDate: row.noticeDate,
    deadlineDate: row.deadlineDate,
    deadlineTime: row.deadlineTime,
    methodCode: row.methodCode,
    methodName: row.methodName,
    procurementGroup: row.procurementGroup,
    bidReference: row.bidReference,
    title: row.title,
    contactEmail: row.contactEmail,
    // Some upstream bodies arrive entity-encoded twice (&amp;nbsp;): decode what is left.
    bodyText: row.bodyHtml === null ? '' : decodeEntities(htmlToText(row.bodyHtml)),
    country: row.country,
    url: row.sourceUrl ?? `${NOTICE_PAGE}${row.id}`,
    projectId: row.projectId,
  };
}

function money(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

export async function readProjectNotices(db: Database, projectId: string): Promise<RadarNotice[]> {
  const rows = await db
    .select(NOTICE_COLUMNS)
    .from(notices)
    .where(
      and(
        eq(notices.source, 'worldbank'),
        eq(notices.projectId, projectId),
        isNull(notices.upstreamDeletedAt),
      ),
    );
  return rows.map(toRadarNotice);
}

export async function readNotices(
  db: Database,
  ids: readonly string[],
): Promise<(RadarNotice & { projectId: string | null })[]> {
  if (ids.length === 0) {
    return [];
  }
  const rows = await db
    .select(NOTICE_COLUMNS)
    .from(notices)
    .where(and(eq(notices.source, 'worldbank'), inArray(notices.id, [...ids])));
  return rows.map(toRadarNotice);
}

type BidderRow = Pick<
  AwardBidderRow,
  'role' | 'name' | 'country' | 'price' | 'currency' | 'rejectionReason' | 'jvMembers'
>;
type AwardRow = Pick<
  ContractAwardRow,
  'currency' | 'bidOpeningPrice' | 'evaluatedPrice' | 'contractPrice' | 'awardDate' | 'isAnonymous'
>;

function toBidder(row: BidderRow): RadarBidder {
  return {
    role: row.role,
    name: row.name,
    country: row.country ?? null,
    price: money(row.price ?? null),
    currency: row.currency ?? null,
    rejectionReason: row.rejectionReason ?? null,
    jvMembers: row.jvMembers ?? [],
  };
}

function toAward(notice: RadarNotice, row: AwardRow, bidders: readonly BidderRow[]): RadarAward {
  return {
    notice,
    currency: row.currency ?? null,
    bidOpeningPrice: money(row.bidOpeningPrice ?? null),
    evaluatedPrice: money(row.evaluatedPrice ?? null),
    contractPrice: money(row.contractPrice ?? null),
    awardDate: row.awardDate ?? null,
    bidders: bidders.map(toBidder),
  };
}

/** Only for the parsed-at stamp `awardRows` writes, which the radar never reads. */
const UNUSED_PARSED_AT = new Date(0);

/**
 * The award of each award notice given, with its bidders in published order.
 * Each is read from the notice's own HTML with Pintell's award parser; the
 * stored rows are the fallback. Mirrored rows come from the feed, whose
 * parser misses "Evaluated Firm(s)": it dropped the rivals of OP00412999 and
 * OP00378324 (two QCBS awards that would read as single bids) and filed those
 * of OP00203275 under the winner's joint venture.
 */
export async function readAwards(
  db: Database,
  awardNotices: readonly RadarNotice[],
): Promise<RadarAward[]> {
  const ids = awardNotices
    .filter((notice) => notice.noticeType === 'Contract Award')
    .map((notice) => notice.id);
  if (ids.length === 0) {
    return [];
  }
  const [rows, bidders, bodies] = await Promise.all([
    db.select().from(contractAwards).where(inArray(contractAwards.noticeId, ids)),
    db
      .select()
      .from(awardBidders)
      .where(inArray(awardBidders.noticeId, ids))
      .orderBy(awardBidders.noticeId, awardBidders.role, awardBidders.position),
    db
      .select({ id: notices.id, bodyHtml: notices.bodyHtml })
      .from(notices)
      .where(inArray(notices.id, ids)),
  ]);
  const storedBidders = new Map<string, BidderRow[]>();
  for (const row of bidders) {
    storedBidders.set(row.noticeId, [...(storedBidders.get(row.noticeId) ?? []), row]);
  }
  const storedAward = new Map(rows.map((row) => [row.noticeId, row]));
  const html = new Map(bodies.map((row) => [row.id, row.bodyHtml]));
  return awardNotices.flatMap((notice): RadarAward[] => {
    const body = html.get(notice.id) ?? null;
    const parsed =
      body === null ? null : awardRows(parseAwardText(body), notice.noticeDate, UNUSED_PARSED_AT);
    const stored = storedBidders.get(notice.id) ?? [];
    // The richer reading wins: the parse, unless it found no winner or fewer bids than the stored rows.
    if (
      parsed !== null &&
      parsed.bidders.some((row) => row.role === 'awarded') &&
      parsed.bidders.length >= stored.length
    ) {
      return parsed.award.isAnonymous === true
        ? []
        : [toAward(notice, parsed.award, parsed.bidders)];
    }
    const row = storedAward.get(notice.id);
    return row === undefined || row.isAnonymous ? [] : [toAward(notice, row, stored)];
  });
}

export async function readProject(db: Database, projectId: string): Promise<RadarProject | null> {
  const [row] = await db
    .select({
      id: projects.id,
      name: projects.name,
      country: projects.country,
      implementingAgency: projects.implementingAgency,
      teamLead: projects.teamLeadRaw,
      approvalDate: projects.boardApprovalDate,
      closingDate: projects.closingDate,
    })
    .from(projects)
    .where(eq(projects.id, projectId));
  return row ?? null;
}
