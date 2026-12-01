import {
  type BudgetType,
  type ConsultingAudience,
  type ConsultingSubcategory,
  type DeadlinePrecision,
  type NoticeProvenance,
  type NoticeSource,
  type OpportunityKind,
  type ResolvedDeadline,
  radarSeveritySchema,
  type Sector,
  type TenderBudget,
  type TenderCategory,
  type TenderListItem,
} from '@pintell/contracts';
import { hasReadableDocument, noticeRadarLevel } from '@pintell/db';
import { notices, projects } from '@pintell/db/schema';
import { formatLocalClock, parseLocalTime, tenderStage } from '@pintell/domain/tenders';

import { noticeSourceUrl } from './source-urls.js';
import { countryList, isoDateOrNull, moneyOrNull, projectIdOrNull, textOrNull } from './wire.js';

/**
 * The columns one list row needs — never the body. `projectAmountUsd` comes
 * from a LEFT JOIN on `projects` (primary key), `hasDocuments` from an EXISTS
 * over `notice_documents` (primary key prefix); both are per-row index
 * lookups bounded by the page size.
 */
export const noticeListColumns = {
  id: notices.id,
  source: notices.source,
  funderName: notices.funderName,
  provenance: notices.provenance,
  noticeType: notices.noticeType,
  noticeStatus: notices.noticeStatus,
  title: notices.title,
  country: notices.country,
  countries: notices.countries,
  regionLabel: notices.regionLabel,
  projectId: notices.projectId,
  projectName: notices.projectName,
  bidReference: notices.bidReference,
  procurementMethodCode: notices.procurementMethodCode,
  procurementMethodName: notices.procurementMethodName,
  category: notices.category,
  subcategory: notices.subcategory,
  audience: notices.consultingAudience,
  kind: notices.opportunityKind,
  sectors: notices.sectors,
  estimatedValue: notices.estimatedValue,
  currency: notices.currency,
  budgetType: notices.budgetType,
  noticeDate: notices.noticeDate,
  plannedOpeningDate: notices.plannedOpeningDate,
  deadlineAt: notices.deadlineAt,
  deadlineDate: notices.deadlineDate,
  deadlineTimeRaw: notices.deadlineTimeRaw,
  deadlineTimeZone: notices.deadlineTimeZone,
  deadlinePrecision: notices.deadlinePrecision,
  contactWebUrl: notices.contactWebUrl,
  sourceUrl: notices.sourceUrl,
  projectAmountUsd: projects.totalAmountUsd,
  hasDocuments: hasReadableDocument(),
  radarLevel: noticeRadarLevel(),
};

export interface NoticeListRow {
  readonly id: string;
  readonly source: NoticeSource;
  readonly funderName: string | null;
  readonly provenance: NoticeProvenance;
  readonly noticeType: string | null;
  /** The issuer's status: `Closed`/`Cancelled` put an opportunity in the `closed` stage. */
  readonly noticeStatus: string | null;
  readonly title: string | null;
  readonly country: string | null;
  readonly countries: readonly string[];
  /** The funder's region name for a regional notice (`notices.region_label`). */
  readonly regionLabel: string | null;
  readonly projectId: string | null;
  readonly projectName: string | null;
  readonly bidReference: string | null;
  readonly procurementMethodCode: string | null;
  readonly procurementMethodName: string | null;
  readonly category: TenderCategory;
  readonly subcategory: ConsultingSubcategory | null;
  readonly audience: ConsultingAudience | null;
  readonly kind: OpportunityKind;
  readonly sectors: readonly Sector[];
  readonly estimatedValue: string | null;
  readonly currency: string | null;
  readonly budgetType: BudgetType | null;
  readonly noticeDate: string | null;
  readonly plannedOpeningDate: string | null;
  readonly deadlineAt: Date | null;
  readonly deadlineDate: string | null;
  readonly deadlineTimeRaw: string | null;
  readonly deadlineTimeZone: string | null;
  readonly deadlinePrecision: DeadlinePrecision | null;
  readonly contactWebUrl: string | null;
  /** The notice's own page as the feed sends it (`notices.source_url`). */
  readonly sourceUrl: string | null;
  readonly projectAmountUsd: string | null;
  readonly hasDocuments: boolean;
  /** The radar's top level under the current rules (`noticeRadarLevel`); absent where not selected. */
  readonly radarLevel?: string | null;
}

type DeadlineColumns = Pick<
  NoticeListRow,
  'deadlineAt' | 'deadlineDate' | 'deadlineTimeRaw' | 'deadlineTimeZone' | 'deadlinePrecision'
>;

/**
 * The stored instant with what only the halves know (the published clock and
 * zone). The instant is never re-derived here: `deadline_at` is what every
 * open/closed decision already used, and a second derivation is how the
 * legacy card and countdown came to disagree by a day (D67).
 */
export function toResolvedDeadline(row: DeadlineColumns): ResolvedDeadline | null {
  if (row.deadlineAt === null) {
    return null;
  }
  const at = row.deadlineAt.toISOString();
  const clock = parseLocalTime(row.deadlineTimeRaw);
  return {
    at,
    date: isoDateOrNull(row.deadlineDate) ?? at.slice(0, 10),
    localTime: clock === null ? null : formatLocalClock(clock),
    timezone: textOrNull(row.deadlineTimeZone, 64),
    precision: row.deadlinePrecision ?? 'end_of_day_utc',
  };
}

/** The budget the notice states, with whether it is a ceiling; null when none is stated. */
export function toTenderBudget(
  row: Pick<NoticeListRow, 'estimatedValue' | 'currency' | 'budgetType'>,
): TenderBudget | null {
  const money = moneyOrNull(row.estimatedValue, row.currency);
  return money === null ? null : { ...money, type: row.budgetType };
}

/** A notice's display title: its own, else its project's, else its id. */
export function noticeTitle(row: Pick<NoticeListRow, 'id' | 'title' | 'projectName'>): string {
  return textOrNull(row.title) ?? textOrNull(row.projectName) ?? row.id;
}

export function toTenderListItem(row: NoticeListRow, now: Date): TenderListItem {
  return {
    id: row.id,
    source: row.source,
    funderName: textOrNull(row.funderName),
    provenance: row.provenance,
    noticeType: row.noticeType ?? '',
    stage: tenderStage(
      { noticeType: row.noticeType, deadlineAt: row.deadlineAt, noticeStatus: row.noticeStatus },
      now,
    ),
    kind: row.kind,
    title: noticeTitle(row),
    countries: countryList(row.country, row.countries),
    regionLabel: row.regionLabel,
    projectId: projectIdOrNull(row.projectId),
    projectName: row.projectName,
    referenceNo: row.bidReference,
    procurementMethodCode: row.procurementMethodCode,
    procurementMethodName: row.procurementMethodName,
    category: row.category,
    // The database already refuses these outside Consulting; restated so a
    // row written before that constraint cannot contradict the contract.
    subcategory: row.category === 'consulting' ? row.subcategory : null,
    audience: row.category === 'consulting' ? row.audience : null,
    sectors: [...row.sectors],
    publishedOn: isoDateOrNull(row.noticeDate),
    plannedOpeningOn: isoDateOrNull(row.plannedOpeningDate),
    deadline: toResolvedDeadline(row),
    projectAmount: moneyOrNull(row.projectAmountUsd, 'USD'),
    budget: toTenderBudget(row),
    hasDocuments: row.hasDocuments,
    sourceUrl: noticeSourceUrl(row.source, row.id, row.contactWebUrl, row.sourceUrl),
    radarLevel: radarSeveritySchema.safeParse(row.radarLevel).data ?? null,
  };
}

/**
 * The stage re-derived for `now`. A cached row keeps its deadline instant, so
 * a tender that closed after the row was cached is not shown as open. A
 * `closed` stage stays closed: the issuer may have closed it before its
 * deadline (the item no longer carries the status), and time only closes more.
 */
export function withCurrentStage<
  Item extends Pick<TenderListItem, 'noticeType' | 'deadline' | 'stage'>,
>(item: Item, now: Date): Item {
  const deadlineAt = item.deadline === null ? null : new Date(item.deadline.at);
  if (item.stage === 'closed') {
    return item;
  }
  return { ...item, stage: tenderStage({ noticeType: item.noticeType, deadlineAt }, now) };
}
