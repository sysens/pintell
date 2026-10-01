import {
  type CategorySource,
  type Money,
  type OpportunityDetails,
  opportunityDetailsSchema,
} from '@pintell/contracts';
import type { notices } from '@pintell/db/schema';
import {
  classifyCategory,
  htmlToText,
  parseCalendarDate,
  resolveDeadline,
  rulesMayOverwrite,
  sanitizeNoticeHtml,
  shouldApplyRulesGuess,
} from '@pintell/domain/tenders';
import type { SourceNotice } from '@pintell/sources';

import {
  type CategoryColumns,
  type CategoryDecision,
  categoryColumns,
  decisionFromGuess,
} from '../shared/category-block.js';

export type NoticeInsert = typeof notices.$inferInsert;
/** Every column an update may set; the key and the publisher never change. */
export type NoticeUpdate = Omit<NoticeInsert, 'id' | 'source' | 'createdAt'>;

/** What the writer knows about a stored row before deciding how to write it. */
export interface StoredNoticeState {
  readonly contentHash: string | null;
  readonly categorySource: CategorySource | null;
}

export interface NoticeRow {
  readonly insert: NoticeInsert;
  readonly update: NoticeUpdate;
  /** False when the stored category is protected (or would regress to unknown) and was left alone. */
  readonly categoryWritten: boolean;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** numeric(18,2): sixteen integer digits. A larger "budget" is a parse artefact, not money. */
const MAX_MONEY = 1e16;

function text(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function isoDate(value: string | null): string | null {
  const date = value?.slice(0, 10) ?? null;
  return date !== null && ISO_DATE.test(date) ? date : null;
}

/**
 * The structured facts as the contract states them. The adapter builds them to
 * the schema; a value that still fails it (a bank printing a field out of
 * range) is dropped whole rather than stored half-valid — the API would
 * withhold it anyway.
 */
export function opportunityDetails(value: OpportunityDetails | null): OpportunityDetails | null {
  if (value === null) {
    return null;
  }
  const parsed = opportunityDetailsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function money(value: Money | null): { estimatedValue: string | null; currency: string | null } {
  if (value === null || !Number.isFinite(value.amount) || Math.abs(value.amount) >= MAX_MONEY) {
    return { estimatedValue: null, currency: null };
  }
  return { estimatedValue: value.amount.toFixed(2), currency: value.currency };
}

/**
 * The direction to write, or null to leave the stored one alone.
 *
 * A category the source states (ADB: consulting; ECEPP's own labels) is
 * rules-sourced at full confidence; otherwise the keyword classifier decides.
 * Either way a stored `manual`, `ai` or `agent` label is never overwritten
 * (`shouldApplyRulesGuess`): a keyword table moving is no reason to undo a
 * person's decision or a paid model reading, and `unknown` never replaces an
 * answer already recorded.
 */
function decideCategory(
  notice: SourceNotice,
  noticeText: string,
  stored: StoredNoticeState | null,
): CategoryDecision | null {
  const hint = notice.categoryHint;
  if (hint !== null) {
    if (
      stored !== null &&
      (!rulesMayOverwrite(stored.categorySource) || hint.category === 'unknown')
    ) {
      return null;
    }
    return hint.category === 'unknown'
      ? { category: 'unknown', source: null, confidence: null, rationale: hint.rationale }
      : { category: hint.category, source: 'rules', confidence: 1, rationale: hint.rationale };
  }
  const guess = classifyCategory({
    description: text(notice.description) ?? text(notice.title),
    projectName: text(notice.projectName),
    noticeText,
    procurementMethodCode: text(notice.procurementMethodCode),
    procurementGroup: text(notice.procurementGroup),
  });
  if (stored === null || shouldApplyRulesGuess(stored.categorySource, guess)) {
    return decisionFromGuess(guess);
  }
  return null;
}

/**
 * One `SourceNotice` as the row we store, applying the domain policies the
 * source package deliberately leaves raw: the body is sanitised with the
 * allow-list (raw kept only for audit), the deadline halves are resolved to an
 * instant in the zone the source states or the country implies, and the
 * direction is classified without overwriting protected labels.
 *
 * `listingRead` marks a listing source (ADB, EBRD) whose detail page was read
 * now: its read time is recorded so the staleness bound restarts.
 */
export function mapNoticeRow(
  notice: SourceNotice,
  options: {
    readonly now: Date;
    readonly stored: StoredNoticeState | null;
    readonly listingRead: boolean;
  },
): NoticeRow {
  const { now } = options;
  const bodyHtml = sanitizeNoticeHtml(notice.bodyHtml);
  const noticeText = notice.bodyText ?? htmlToText(bodyHtml);
  // The source's zone hint (Manila for ADB, London for EBRD) is the domain's
  // SOURCE_TIME_ZONES entry for that source; resolveDeadline applies it by
  // source, and falls back to the borrower country's zone for the World Bank.
  const deadline = resolveDeadline({
    date: parseCalendarDate(notice.deadlineDate),
    time: notice.deadlineTimeRaw,
    country: notice.country,
    source: notice.source,
  });
  const countries =
    notice.countries.length > 0
      ? [...notice.countries]
      : notice.country === ''
        ? []
        : [notice.country];
  const content: NoticeUpdate = {
    noticeType: text(notice.noticeType),
    noticeStatus: text(notice.noticeStatus),
    noticeLanguage: text(notice.language),
    title: text(notice.title),
    noticeDate: isoDate(notice.noticeDate),
    submissionDate: isoDate(notice.submissionDate),
    deadlineDate: isoDate(notice.deadlineDate),
    deadlineTimeRaw: text(notice.deadlineTimeRaw),
    deadlineAt: deadline?.instant ?? null,
    deadlineTimeZone: deadline?.timeZone ?? null,
    deadlinePrecision: deadline?.precision ?? null,
    country: text(notice.country),
    countries,
    projectId: text(notice.projectId),
    projectName: text(notice.projectName),
    bidReference: text(notice.bidReference),
    procurementGroup: text(notice.procurementGroup),
    procurementMethodCode: text(notice.procurementMethodCode),
    procurementMethodName: text(notice.procurementMethodName),
    contactName: text(notice.contact.name),
    contactOrganization: text(notice.contact.organization),
    contactAddress: text(notice.contact.address),
    contactCountry: text(notice.contact.country),
    contactPhone: text(notice.contact.phone),
    contactEmail: text(notice.contact.email),
    contactWebUrl: text(notice.contact.webUrl),
    bodyHtml: bodyHtml === '' ? null : bodyHtml,
    bodyRaw: text(notice.bodyHtml),
    ...money(notice.estimatedValue),
    budgetType: notice.opportunity.budgetType,
    opportunityKind: notice.opportunity.kind,
    sectors: [...notice.opportunity.sectors],
    sectorLabels: [...notice.opportunity.sectorLabels],
    opportunity: opportunityDetails(notice.opportunity.details),
    contentHash: notice.contentHash,
    listingHash: notice.listingHash,
    rawPayload: notice.rawPayload,
    lastSyncedAt: now,
    // Only a create or a changed content hash is ever mapped (`planUpserts`);
    // an unchanged re-read is written by the store's `reads` arm instead.
    contentChangedAt: now,
    ...(options.listingRead ? { detailFetchedAt: now } : {}),
  };
  const decision = decideCategory(notice, noticeText, options.stored);
  const category: CategoryColumns | null =
    decision === null
      ? null
      : categoryColumns(
          decision,
          {
            description: text(notice.description) ?? text(notice.title),
            projectName: text(notice.projectName),
            noticeText,
            procurementMethodCode: text(notice.procurementMethodCode),
            procurementMethodName: text(notice.procurementMethodName),
            audienceHint: notice.audienceHint,
          },
          now,
        );
  const update: NoticeUpdate = category === null ? content : { ...content, ...category };
  return {
    insert: { ...update, id: notice.id, source: notice.source },
    update,
    categoryWritten: category !== null,
  };
}
