import { createHash } from 'node:crypto';

import type {
  CategorySource,
  ConsultingAudience,
  ConsultingSubcategory,
  ManualNoticeFields,
  TenderCategory,
} from '@pintell/contracts';
import type { notices } from '@pintell/db/schema';
import type { WrittenNotice } from '@pintell/domain/tenders';
import { parseCalendarDate, resolveDeadline, sanitizeNoticeHtml } from '@pintell/domain/tenders';

type NoticeInsert = typeof notices.$inferInsert;

/** The columns a manual notice write sets; the key, funder id, provenance and author are the writer's. */
export type ManualNoticeContent = Omit<
  NoticeInsert,
  'id' | 'source' | 'provenance' | 'createdByUserId' | 'createdAt' | 'updatedAt'
>;

/** The stored direction a save may keep instead of overwriting. */
export interface StoredCategory {
  readonly category: TenderCategory;
  readonly categorySource: CategorySource | null;
  readonly subcategory: ConsultingSubcategory | null;
  readonly consultingAudience: ConsultingAudience | null;
}

export interface ManualNoticeWrite {
  readonly content: ManualNoticeContent;
  /** Nobody set the direction: the classifier is asked right after the write. */
  readonly unclassified: boolean;
  readonly contentHash: string;
}

/** The funder's own words, stable across saves: the fields in schema order. */
export function manualContentHash(fields: ManualNoticeFields): string {
  return createHash('sha256').update(JSON.stringify(fields)).digest('hex');
}

function sameCategory(fields: ManualNoticeFields, stored: StoredCategory): boolean {
  const consulting = fields.category === 'consulting';
  return (
    fields.category === stored.category &&
    (consulting ? fields.subcategory : null) === stored.subcategory &&
    (consulting ? fields.consultingAudience : null) === stored.consultingAudience
  );
}

/**
 * The direction block to write, or null to keep the stored one. An operator's
 * choice is `manual` (protected from every classifier run), as the console's
 * category review writes it; `unknown` leaves the direction to the
 * classifier. Saving an edit that did not touch a direction the classifier
 * set keeps it: the form shows the stored label, and showing is not deciding.
 */
function categoryBlock(
  fields: ManualNoticeFields,
  stored: StoredCategory | null,
  now: Date,
): Partial<ManualNoticeContent> | null {
  if (
    stored !== null &&
    fields.category !== 'unknown' &&
    stored.categorySource !== 'manual' &&
    sameCategory(fields, stored)
  ) {
    return null;
  }
  const consulting = fields.category === 'consulting';
  return {
    category: fields.category,
    categorySource: fields.category === 'unknown' ? null : 'manual',
    categoryConfidence: null,
    categoryRationale: null,
    categoryUpdatedAt: now,
    subcategory: consulting ? fields.subcategory : null,
    subcategoryConfidence: null,
    consultingAudience: consulting ? fields.consultingAudience : null,
  };
}

/** The primary country first, then the others, each once. */
function countryList(fields: ManualNoticeFields): string[] {
  return [...new Set([fields.country, ...fields.countries])];
}

/**
 * An operator's notice as the row we store, with the policies the worker
 * applies to a bank's notice (`mapNoticeRow`): the body sanitised with the
 * notice allow-list (the typed HTML kept raw for audit), the deadline halves
 * resolved to one instant (in the zone the operator states, else the
 * funder's or the country's), a content hash so `content_changed_at` moves
 * only when the notice did, and the read time. The search vector is a
 * generated column and follows the stored text by itself.
 */
export function manualNoticeWrite(
  fields: ManualNoticeFields,
  options: {
    readonly now: Date;
    readonly stored: StoredCategory | null;
    readonly storedHash: string | null;
  },
): ManualNoticeWrite {
  const { now } = options;
  const bodyHtml = sanitizeNoticeHtml(fields.bodyHtml);
  const deadline = resolveDeadline({
    date: parseCalendarDate(fields.deadlineDate),
    time: fields.deadlineTime,
    country: fields.country,
    source: fields.source,
    timeZone: fields.deadlineTimeZone,
  });
  const contentHash = manualContentHash(fields);
  const category = categoryBlock(fields, options.stored, now);
  const content: ManualNoticeContent = {
    funderName: fields.source === 'other' ? fields.funderName : null,
    noticeType: fields.noticeType,
    noticeStatus: fields.noticeStatus,
    noticeLanguage: fields.noticeLanguage,
    title: fields.title,
    noticeDate: fields.noticeDate,
    submissionDate: fields.submissionDate,
    deadlineDate: fields.deadlineDate,
    deadlineTimeRaw: fields.deadlineTime,
    deadlineAt: deadline?.instant ?? null,
    deadlineTimeZone: deadline?.timeZone ?? null,
    deadlinePrecision: deadline?.precision ?? null,
    country: fields.country,
    countries: countryList(fields),
    projectId: fields.projectId,
    projectName: fields.projectName,
    bidReference: fields.bidReference,
    procurementGroup: fields.procurementGroup,
    procurementMethodCode: fields.procurementMethodCode,
    procurementMethodName: fields.procurementMethodName,
    contactName: fields.contactName,
    contactOrganization: fields.contactOrganization,
    contactAddress: fields.contactAddress,
    contactCity: fields.contactCity,
    contactCountry: fields.contactCountry,
    contactPhone: fields.contactPhone,
    contactEmail: fields.contactEmail,
    contactWebUrl: fields.contactWebUrl,
    bodyHtml: bodyHtml === '' ? null : bodyHtml,
    bodyRaw: fields.bodyHtml,
    estimatedValue: fields.estimatedValue === null ? null : fields.estimatedValue.toFixed(2),
    currency: fields.estimatedValue === null ? null : fields.currency,
    budgetType: fields.budgetType,
    opportunityKind: fields.opportunityKind,
    sectors: [...new Set(fields.sectors)],
    sectorLabels: [...new Set(fields.sectorLabels)],
    opportunity: fields.opportunity,
    contentHash,
    listingHash: null,
    rawPayload: null,
    lastSyncedAt: now,
    ...(options.storedHash === contentHash ? {} : { contentChangedAt: now }),
    ...category,
  };
  return { content, unclassified: fields.category === 'unknown', contentHash };
}

/** The facts follow-up planning reads about the written notice. */
export function writtenNotice(id: string, content: ManualNoticeContent): WrittenNotice {
  return {
    id,
    noticeType: content.noticeType ?? null,
    deadlineAt: content.deadlineAt ?? null,
    publishedOn: content.noticeDate ?? null,
    countries: content.countries ?? [],
    hasBody: content.bodyHtml !== null && content.bodyHtml !== undefined,
  };
}
