import type { NoticeDetail } from '@ifi/contracts';
import { opportunityDetailsSchema, type OpportunityDetails } from '@pintell/contracts';
import {
  canonicalCountries,
  canonicalCountry,
  rulesMayOverwrite,
  sanitizeNoticeHtml,
} from '@pintell/domain/tenders';

import type { LocalNotice, NoticeInsert, NoticeUpdate } from './store.js';

/** numeric(18,2): sixteen integer digits. A larger "budget" is not stored (as the syncs do). */
const MAX_MONEY_DIGITS = 16;
const DECIMAL = /^(-?)(\d+)(?:\.(\d+))?$/;
const ISO_CURRENCY = /^[A-Z]{3}$/;

/**
 * The decimal as numeric(18,2) text, from the string the feed sends (never
 * through a binary float), or nothing when it cannot be stored or names no ISO
 * currency (the `notices_currency_iso` check).
 */
function money(
  value: string | null,
  currency: string | null,
): Pick<NoticeUpdate, 'estimatedValue' | 'currency'> {
  const match = value === null ? null : DECIMAL.exec(value);
  const whole = match?.[2];
  if (match === null || whole === undefined || whole.length > MAX_MONEY_DIGITS) {
    return { estimatedValue: null, currency: null };
  }
  if (currency === null || !ISO_CURRENCY.test(currency)) {
    return { estimatedValue: null, currency: null };
  }
  const cents = `${match[3] ?? ''}00`.slice(0, 2);
  return { estimatedValue: `${match[1] ?? ''}${whole}.${cents}`, currency };
}

/** The bank's own form, as Pintell's contract states it; a value that fails it is dropped whole. */
function opportunity(value: NoticeDetail['opportunity']): OpportunityDetails | null {
  if (value === null) {
    return null;
  }
  const parsed = opportunityDetailsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function instant(value: string | null): Date | null {
  return value === null ? null : new Date(value);
}

/**
 * The category block, or null to leave the stored one alone. The aggregator
 * classifies with the rules only; a label a person, a model or an agent set
 * here (`manual`, `ai`, `agent`) is Pintell's and is never overwritten
 * (`rulesMayOverwrite`).
 *
 * The feed's `unknown` withdraws a `rules` answer: in write mode the feed is the
 * only rules classifier, so the answer it replaces is its own earlier verdict.
 * On 2026-11-30 that was 20 AIIB notices, all `construction` at confidence 0.111
 * from the word "Infrastructure" in the bank's sector label, which the feed
 * stopped reading (its audit 5.2). An answer without a source stays, as the
 * syncs kept it.
 */
function category(
  feed: NoticeDetail,
  stored: LocalNotice | null,
  now: Date,
): Partial<NoticeUpdate> | null {
  if (stored !== null) {
    if (!rulesMayOverwrite(stored.categorySource)) {
      return null;
    }
    if (
      feed.category === 'unknown' &&
      stored.category !== 'unknown' &&
      stored.categorySource !== 'rules'
    ) {
      return null;
    }
  }
  const consulting = feed.category === 'consulting';
  return {
    category: feed.category,
    categorySource: feed.category === 'unknown' ? null : 'rules',
    categoryConfidence: feed.categoryConfidence,
    categoryRationale: feed.categoryRationale?.slice(0, 1000) ?? null,
    categoryUpdatedAt: now,
    subcategory: consulting ? feed.subcategory : null,
    // The feed does not carry the split's confidence; a manual entry leaves it null too.
    subcategoryConfidence: null,
    consultingAudience: consulting ? feed.consultingAudience : null,
  };
}

export interface NoticeColumns {
  /** The whole row for a notice Pintell does not hold yet. */
  readonly insert: NoticeInsert;
  /**
   * The aggregator-owned columns for a stored row. Never in it: provenance,
   * `created_by_user_id`, `funder_name` (an operator's), `body_raw` and the
   * sync bookkeeping (hashes, raw payload) the aggregator keeps to itself.
   */
  readonly update: NoticeUpdate;
}

/**
 * A feed notice as Pintell's `notices` columns. The body is sanitised again
 * with Pintell's own allow-list: the aggregator is an upstream like any other
 * (docs/CONVENTIONS.md, "Security").
 */
export function noticeColumns(
  feed: NoticeDetail,
  stored: LocalNotice | null,
  now: Date,
): NoticeColumns {
  const bodyHtml = feed.bodyHtml === null ? '' : sanitizeNoticeHtml(feed.bodyHtml);
  const content: NoticeUpdate = {
    noticeType: feed.kind,
    noticeStatus: feed.status,
    noticeLanguage: feed.language,
    title: feed.title,
    noticeDate: feed.publishedAt,
    // Optional in the feed contract (absent from an older feed): absent stores null.
    plannedOpeningDate: feed.plannedOpeningDate ?? null,
    submissionDate: feed.submissionDate,
    deadlineDate: feed.deadlineDate,
    deadlineTimeRaw: feed.deadlineLocalTime,
    deadlineAt: instant(feed.deadlineAt),
    deadlineTimeZone: feed.deadlineTimeZone,
    deadlinePrecision: feed.deadlinePrecision,
    // Each source spells countries its own way (EBRD "Turkey", AIIB "Türkiye");
    // stored in one spelling, a country is one filter value and one facet row.
    country: feed.country === null ? null : canonicalCountry(feed.country),
    countries: canonicalCountries(feed.countries),
    // Optional in the feed contract; a notice the feed no longer calls regional loses it.
    regionLabel: feed.scope === 'regional' ? (feed.regionLabel ?? 'Regional') : null,
    projectId: feed.projectId,
    projectName: feed.projectName,
    bidReference: feed.bidReference,
    procurementGroup: feed.procurementGroup,
    procurementMethodCode: feed.procurementMethod,
    procurementMethodName: feed.procurementMethodName,
    contactName: feed.contact.name,
    contactOrganization: feed.contact.organization,
    contactAddress: feed.contact.address,
    contactCity: feed.contact.city,
    contactCountry: feed.contact.country,
    contactPhone: feed.contact.phone,
    contactEmail: feed.contact.email,
    contactWebUrl: feed.contact.webUrl,
    sourceUrl: feed.sourceUrl ?? null,
    bodyHtml: bodyHtml === '' ? null : bodyHtml,
    ...money(feed.estimatedValue, feed.currency),
    budgetType: feed.budgetType,
    opportunityKind: feed.opportunityKind,
    sectors: [...feed.sectors],
    sectorLabels: [...feed.sectorLabels],
    opportunity: opportunity(feed.opportunity),
    contentChangedAt: new Date(feed.contentChangedAt),
    lastSyncedAt: now,
    // The notice is published again: a deletion kept for its product data is over.
    upstreamDeletedAt: null,
  };
  const block = category(feed, stored, now);
  const update: NoticeUpdate = block === null ? content : { ...content, ...block };
  return { insert: { ...update, id: feed.id, source: feed.source }, update };
}

/** The content moved since Pintell stored it: what "updated" means to the follow-ups. */
export function contentChanged(feed: NoticeDetail, stored: LocalNotice): boolean {
  return new Date(feed.contentChangedAt).getTime() !== stored.contentChangedAt.getTime();
}
