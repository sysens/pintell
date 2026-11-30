import type {
  CategorySource,
  ConsoleNotice,
  ConsoleNoticeDetail,
  ConsultingAudience,
  ConsultingSubcategory,
  NoticeProvenance,
  NoticeSource,
  TenderCategory,
} from '@pintell/contracts';
import { qualified } from '@pintell/db';
import { notices, users } from '@pintell/db/schema';
import { tenderStage } from '@pintell/domain/tenders';
import { sql } from 'drizzle-orm';

import { adbProjectUrlColumn, noticeSourceUrl } from '../../catalog/source-urls.js';

/** Columns `toConsoleNotice` reads. Body sizes are measured in SQL; bodies are not loaded. */
export const noticeColumns = {
  id: notices.id,
  source: notices.source,
  funderName: notices.funderName,
  provenance: notices.provenance,
  noticeType: notices.noticeType,
  noticeStatus: notices.noticeStatus,
  deadlineAt: notices.deadlineAt,
  country: notices.country,
  countries: notices.countries,
  projectId: notices.projectId,
  bidReference: notices.bidReference,
  title: notices.title,
  noticeDate: notices.noticeDate,
  deadlineDate: notices.deadlineDate,
  procurementMethodCode: notices.procurementMethodCode,
  category: notices.category,
  sanitizedChars: sql<number>`coalesce(char_length(${notices.bodyHtml}), 0)`.mapWith(Number),
  rawChars: sql<number>`coalesce(char_length(${notices.bodyRaw}), 0)`.mapWith(Number),
  lastSyncedAt: notices.lastSyncedAt,
  updatedAt: notices.updatedAt,
  adbProjectUrl: adbProjectUrlColumn(),
  sourceUrl: notices.sourceUrl,
};

export interface NoticeRow {
  readonly id: string;
  readonly source: NoticeSource;
  readonly funderName: string | null;
  readonly provenance: NoticeProvenance;
  readonly noticeType: string | null;
  readonly noticeStatus: string | null;
  readonly deadlineAt: Date | null;
  readonly country: string | null;
  readonly countries: string[];
  readonly projectId: string | null;
  readonly bidReference: string | null;
  readonly title: string | null;
  readonly noticeDate: string | null;
  readonly deadlineDate: string | null;
  readonly procurementMethodCode: string | null;
  readonly category: TenderCategory;
  readonly sanitizedChars: number;
  readonly rawChars: number;
  readonly lastSyncedAt: Date;
  readonly updatedAt: Date;
  readonly adbProjectUrl: string | null;
  readonly sourceUrl: string | null;
}

/** Everything the detail screen adds, bodies included. */
export const noticeDetailColumns = {
  ...noticeColumns,
  projectName: notices.projectName,
  noticeLanguage: notices.noticeLanguage,
  deadlineTimeRaw: notices.deadlineTimeRaw,
  procurementGroup: notices.procurementGroup,
  procurementMethodName: notices.procurementMethodName,
  subcategory: notices.subcategory,
  consultingAudience: notices.consultingAudience,
  categorySource: notices.categorySource,
  categoryConfidence: notices.categoryConfidence,
  categoryRationale: notices.categoryRationale,
  categoryUpdatedAt: notices.categoryUpdatedAt,
  contactName: notices.contactName,
  contactOrganization: notices.contactOrganization,
  contactEmail: notices.contactEmail,
  contactPhone: notices.contactPhone,
  contactAddress: notices.contactAddress,
  contactCity: notices.contactCity,
  contactCountry: notices.contactCountry,
  contactWebUrl: notices.contactWebUrl,
  contentHash: notices.contentHash,
  createdAt: notices.createdAt,
  createdByUserId: notices.createdByUserId,
  createdByName: sql<
    string | null
  >`(select ${users.fullName} from ${users} where ${users.id} = ${qualified(notices.createdByUserId)})`,
  bodyHtml: notices.bodyHtml,
  bodyRaw: notices.bodyRaw,
};

export interface NoticeDetailRow extends NoticeRow {
  readonly projectName: string | null;
  readonly noticeLanguage: string | null;
  readonly deadlineTimeRaw: string | null;
  readonly procurementGroup: string | null;
  readonly procurementMethodName: string | null;
  readonly subcategory: ConsultingSubcategory | null;
  readonly consultingAudience: ConsultingAudience | null;
  readonly categorySource: CategorySource | null;
  readonly categoryConfidence: number | null;
  readonly categoryRationale: string | null;
  readonly categoryUpdatedAt: Date | null;
  readonly contactName: string | null;
  readonly contactOrganization: string | null;
  readonly contactEmail: string | null;
  readonly contactPhone: string | null;
  readonly contactAddress: string | null;
  readonly contactCity: string | null;
  readonly contactCountry: string | null;
  readonly contactWebUrl: string | null;
  readonly contentHash: string | null;
  readonly createdAt: Date;
  readonly createdByUserId: string | null;
  readonly createdByName: string | null;
  readonly bodyHtml: string | null;
  readonly bodyRaw: string | null;
}

const MAX_COUNTRY_CHARS = 100;

function countriesOf(row: Pick<NoticeRow, 'country' | 'countries'>): string[] {
  const listed =
    row.countries.length > 0 ? row.countries : row.country === null ? [] : [row.country];
  return listed
    .map((country) => country.trim())
    .filter((country) => country !== '' && country.length <= MAX_COUNTRY_CHARS);
}

export function toConsoleNotice(row: NoticeRow, now: Date): ConsoleNotice {
  return {
    id: row.id,
    source: row.source,
    funderName: row.funderName,
    provenance: row.provenance,
    noticeType: row.noticeType ?? '',
    noticeStatus: row.noticeStatus,
    stage: tenderStage(
      { noticeType: row.noticeType, deadlineAt: row.deadlineAt, noticeStatus: row.noticeStatus },
      now,
    ),
    countries: countriesOf(row),
    projectId: row.projectId,
    referenceNo: row.bidReference,
    title: row.title ?? '',
    publishedOn: row.noticeDate,
    deadlineDate: row.deadlineDate,
    procurementMethodCode: row.procurementMethodCode,
    category: row.category,
    sanitizedChars: row.sanitizedChars,
    rawChars: row.rawChars,
    lastSyncedAt: row.lastSyncedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    sourceUrl: noticeSourceUrl(row.source, row.id, row.adbProjectUrl, row.sourceUrl),
  };
}

export function toConsoleNoticeDetail(row: NoticeDetailRow, now: Date): ConsoleNoticeDetail {
  const address = [row.contactAddress, row.contactCity].filter(
    (part): part is string => part !== null && part.trim() !== '',
  );
  const confidence = row.categoryConfidence;
  return {
    ...toConsoleNotice(row, now),
    projectName: row.projectName,
    noticeLanguage: row.noticeLanguage,
    deadlineTime: row.deadlineTimeRaw,
    procurementGroup: row.procurementGroup,
    procurementMethodName: row.procurementMethodName,
    subcategory: row.subcategory,
    audience: row.consultingAudience,
    classification: {
      source: row.categorySource,
      confidence: confidence === null ? null : Math.min(1, Math.max(0, confidence)),
      rationale: row.categoryRationale,
      updatedAt: row.categoryUpdatedAt?.toISOString() ?? null,
    },
    contact: {
      name: row.contactName,
      organization: row.contactOrganization,
      email: row.contactEmail,
      phone: row.contactPhone,
      address: address.length === 0 ? null : address.join(', '),
      country: row.contactCountry,
      webUrl: row.contactWebUrl,
    },
    contentHash: row.contentHash ?? '',
    createdAt: row.createdAt.toISOString(),
    createdBy:
      row.createdByUserId === null ? null : { id: row.createdByUserId, name: row.createdByName },
    bodySanitized: row.bodyHtml ?? '',
    bodyRaw: row.bodyRaw ?? '',
  };
}
