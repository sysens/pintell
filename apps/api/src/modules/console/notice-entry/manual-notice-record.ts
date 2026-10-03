import {
  currencyCodeSchema,
  httpUrlSchema,
  isoDateSchema,
  type ManualNoticeFields,
  MAX_NOTICE_AMOUNT,
  opportunityDetailsSchema,
  projectIdSchema,
  timeZoneSchema,
} from '@pintell/contracts';
import { qualified } from '@pintell/db';
import { notices, users } from '@pintell/db/schema';
import { formatLocalClock, parseLocalTime } from '@pintell/domain/tenders';
import { sql } from 'drizzle-orm';

import type { ManualNoticesRepository } from './manual-notices.repository.js';

/** Everything the edit form shows, read in one row. */
export const recordColumns = {
  id: notices.id,
  source: notices.source,
  funderName: notices.funderName,
  provenance: notices.provenance,
  title: notices.title,
  country: notices.country,
  countries: notices.countries,
  noticeType: notices.noticeType,
  noticeStatus: notices.noticeStatus,
  noticeLanguage: notices.noticeLanguage,
  opportunityKind: notices.opportunityKind,
  category: notices.category,
  categorySource: notices.categorySource,
  subcategory: notices.subcategory,
  consultingAudience: notices.consultingAudience,
  procurementGroup: notices.procurementGroup,
  procurementMethodCode: notices.procurementMethodCode,
  procurementMethodName: notices.procurementMethodName,
  sectors: notices.sectors,
  sectorLabels: notices.sectorLabels,
  noticeDate: notices.noticeDate,
  submissionDate: notices.submissionDate,
  deadlineDate: notices.deadlineDate,
  deadlineTimeRaw: notices.deadlineTimeRaw,
  deadlineTimeZone: notices.deadlineTimeZone,
  estimatedValue: notices.estimatedValue,
  currency: notices.currency,
  budgetType: notices.budgetType,
  projectId: notices.projectId,
  projectName: notices.projectName,
  bidReference: notices.bidReference,
  contactName: notices.contactName,
  contactOrganization: notices.contactOrganization,
  contactAddress: notices.contactAddress,
  contactCity: notices.contactCity,
  contactCountry: notices.contactCountry,
  contactPhone: notices.contactPhone,
  contactEmail: notices.contactEmail,
  contactWebUrl: notices.contactWebUrl,
  bodyHtml: notices.bodyHtml,
  opportunity: notices.opportunity,
  createdByUserId: notices.createdByUserId,
  createdByName: sql<
    string | null
  >`(select ${users.fullName} from ${users} where ${users.id} = ${qualified(notices.createdByUserId)})`,
  createdAt: notices.createdAt,
  updatedAt: notices.updatedAt,
};

/** One row of `recordColumns`, as `ManualNoticesRepository.record` reads it. */
export type RecordRow = NonNullable<Awaited<ReturnType<ManualNoticesRepository['record']>>>;

/** Trimmed text within `max` code points; null when empty. */
function text(value: string | null, max: number): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : Array.from(trimmed).slice(0, max).join('');
}

function valid<Value>(parsed: { success: true; data: Value } | { success: false }): Value | null {
  return parsed.success ? parsed.data : null;
}

function amount(value: string | null): number | null {
  const parsed = value === null ? Number.NaN : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed < MAX_NOTICE_AMOUNT ? parsed : null;
}

/**
 * The stored row as the form's fields. A manual notice a bank later synced
 * carries the bank's values, which follow the adapters' widths rather than
 * the form's; each value the form cannot take back is left empty rather than
 * making the whole record unreadable. Null when the row names no country.
 */
export function recordFields(row: RecordRow): ManualNoticeFields | null {
  const countries = row.countries
    .map((country) => text(country, 100))
    .filter((country): country is string => country !== null);
  const country = text(row.country, 100) ?? countries[0] ?? null;
  if (country === null) {
    return null;
  }
  const consulting = row.category === 'consulting';
  const value = amount(row.estimatedValue);
  const currency = valid(currencyCodeSchema.safeParse(row.currency));
  const clock = parseLocalTime(row.deadlineTimeRaw);
  return {
    title: text(row.title, 1000) ?? row.id,
    country,
    countries: countries.filter((item) => item !== country).slice(0, 50),
    source: row.source,
    funderName: row.source === 'other' ? text(row.funderName, 200) : null,
    noticeType: text(row.noticeType, 255),
    noticeStatus: text(row.noticeStatus, 64),
    noticeLanguage: text(row.noticeLanguage, 64),
    opportunityKind: row.opportunityKind,
    category: row.category,
    subcategory: consulting ? row.subcategory : null,
    consultingAudience: consulting ? row.consultingAudience : null,
    procurementGroup: text(row.procurementGroup, 32),
    procurementMethodCode: text(row.procurementMethodCode, 32),
    procurementMethodName: text(row.procurementMethodName, 255),
    sectors: [...row.sectors],
    sectorLabels: row.sectorLabels
      .map((label) => text(label, 200))
      .filter((label): label is string => label !== null)
      .slice(0, 30),
    noticeDate: valid(isoDateSchema.safeParse(row.noticeDate)),
    submissionDate: valid(isoDateSchema.safeParse(row.submissionDate)),
    deadlineDate: valid(isoDateSchema.safeParse(row.deadlineDate)),
    deadlineTime: row.deadlineDate === null || clock === null ? null : formatLocalClock(clock),
    // The stored zone is the resolved one; it is shown as stated so a re-save resolves the same instant.
    deadlineTimeZone:
      row.deadlineDate === null ? null : valid(timeZoneSchema.safeParse(row.deadlineTimeZone)),
    estimatedValue: currency === null ? null : value,
    currency: value === null ? null : currency,
    budgetType: row.budgetType,
    projectId: valid(projectIdSchema.safeParse(row.projectId)),
    projectName: text(row.projectName, 1000),
    bidReference: text(row.bidReference, 255),
    contactName: text(row.contactName, 255),
    contactOrganization: text(row.contactOrganization, 512),
    contactAddress: text(row.contactAddress, 1000),
    contactCity: text(row.contactCity, 255),
    contactCountry: text(row.contactCountry, 255),
    contactPhone: text(row.contactPhone, 128),
    contactEmail: text(row.contactEmail, 320),
    contactWebUrl: valid(httpUrlSchema.max(512).safeParse(row.contactWebUrl)),
    // The stored (sanitised) body: what readers see is what the editor starts from.
    bodyHtml: text(row.bodyHtml, 100_000),
    opportunity: valid(opportunityDetailsSchema.safeParse(row.opportunity)),
  };
}
