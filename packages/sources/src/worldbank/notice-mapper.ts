import type { JsonObject } from '@pintell/contracts';

import type { RowIssue } from '../errors.js';
import { parseCalendarDate, parseInstant } from '../shared/dates.js';
import { contentHash } from '../shared/hash.js';
import { NOTICE_FIELD_LIMITS as LIMITS, cleanText, firstNonBlank } from '../shared/text.js';
import type { SourceNotice } from '../types.js';
import { type WorldBankNoticePayload, worldBankNoticeSchema } from './notices-schema.js';
import { worldBankOpportunity } from './opportunity.js';

export type MapOutcome =
  | { readonly ok: true; readonly notice: SourceNotice }
  | { readonly ok: false; readonly issue: RowIssue };

export interface WorldBankMapOptions {
  /** Public notice page; `{id}` is replaced by the notice id. */
  readonly noticeDetailUrlTemplate: string;
}

/**
 * One procnotices record as a `SourceNotice`.
 *
 * Fails soft field by field — roughly a quarter of records carry the contact
 * and deadline block and the rest do not, and date formats differ per field —
 * but refuses a record with no id, or one whose fields are not even scalars,
 * because neither can be stored honestly.
 */
export function mapWorldBankNotice(record: JsonObject, options: WorldBankMapOptions): MapOutcome {
  const parsed = worldBankNoticeSchema.safeParse(record);
  const rawId = cleanText(record.id, LIMITS.id);
  if (!parsed.success) {
    const where = parsed.error.issues[0]?.path.join('.') ?? '';
    return {
      ok: false,
      issue: {
        ref: rawId === '' ? 'record without id' : rawId,
        reason: `unexpected shape at ${where}`,
      },
    };
  }
  const payload = parsed.data;
  const id = cleanText(payload.id, LIMITS.id);
  if (id === '') {
    return { ok: false, issue: { ref: 'record without id', reason: 'no id' } };
  }
  return { ok: true, notice: buildNotice(id, payload, record, options) };
}

function buildNotice(
  id: string,
  payload: WorldBankNoticePayload,
  record: JsonObject,
  options: WorldBankMapOptions,
): SourceNotice {
  const country = cleanText(payload.project_ctry_name, LIMITS.country);
  const description = cleanText(payload.bid_description);
  const projectName = cleanText(payload.project_name);
  const noticeType = cleanText(payload.notice_type, LIMITS.noticeType);
  const body = payload.notice_text;
  const bodyHtml = typeof body === 'string' ? body : cleanText(body);
  return {
    id,
    source: 'worldbank',
    noticeType,
    noticeStatus: cleanText(payload.notice_status, LIMITS.noticeStatus),
    language: cleanText(payload.notice_lang_name, LIMITS.language),
    title: firstNonBlank(description, projectName, noticeType),
    description,
    noticeDate: parseCalendarDate(cleanText(payload.noticedate)),
    submissionDate: parseInstant(cleanText(payload.submission_date)),
    deadlineDate: parseCalendarDate(cleanText(payload.submission_deadline_date)),
    deadlineTimeRaw: cleanText(payload.submission_deadline_time, LIMITS.deadlineTime),
    // The Bank publishes each deadline in the borrower's local time without
    // naming the zone, so the worker derives it from the country.
    deadlineTimeZoneHint: null,
    countries: country === '' ? [] : [country],
    country,
    projectId: cleanText(payload.project_id, LIMITS.projectId),
    projectName,
    bidReference: cleanText(payload.bid_reference_no, LIMITS.bidReference),
    procurementGroup: cleanText(payload.procurement_group, LIMITS.procurementGroup),
    procurementMethodCode: cleanText(payload.procurement_method_code, LIMITS.procurementMethodCode),
    procurementMethodName: cleanText(payload.procurement_method_name, LIMITS.procurementMethodName),
    contact: {
      name: cleanText(payload.contact_name, LIMITS.contactName),
      organization: cleanText(payload.contact_organization, LIMITS.contactOrganization),
      email: cleanText(payload.contact_email, LIMITS.contactEmail),
      phone: cleanText(payload.contact_phone_no, LIMITS.contactPhone),
      address: cleanText(payload.contact_address),
      country: cleanText(payload.contact_ctry_name, LIMITS.contactCountry),
      webUrl: cleanText(payload.contact_web_url, LIMITS.contactWebUrl),
    },
    // Raw on purpose: kept verbatim for audit, sanitised by the worker before storage.
    bodyHtml,
    bodyText: null,
    estimatedValue: null,
    categoryHint: null,
    audienceHint: null,
    opportunity: worldBankOpportunity(payload, noticeType, bodyHtml),
    attachments: [],
    sourceUrl: options.noticeDetailUrlTemplate.replace('{id}', encodeURIComponent(id)),
    listingHash: null,
    contentHash: contentHash(record),
    rawPayload: record,
  };
}
