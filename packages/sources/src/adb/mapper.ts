import {
  bankNoticeId,
  type ConsultingAudience,
  type Money,
  currencyCodeSchema,
} from '@pintell/contracts';

import { parseCalendarDate } from '../shared/dates.js';
import { contentHash, listingHash } from '../shared/hash.js';
import {
  NOTICE_FIELD_LIMITS as LIMITS,
  firstNonBlank,
  linesToHtml,
  truncate,
} from '../shared/text.js';
import type { CountryContext, SourceNotice } from '../types.js';
import { toSourceAttachment } from './attachments-parser.js';
import { composeCsrnBody } from './body.js';
import { ADB_DEADLINE_ZONE } from './config.js';
import { type Placement, isExecuting, resolveCountry } from './countries.js';
import type { CsrnRecord } from './csrn-reader.js';
import { type CsrnRow, csrnListingValues } from './listing-parser.js';
import { CMS_COLUMN_WIDTHS, columnText } from './oa-fields.js';
import { csrnOpportunity } from './opportunity.js';

/**
 * A CSRN is ADB's request for expressions of interest, so it takes the World
 * Bank's wording for the same thing. That one choice puts ADB notices into the
 * actionable feed, extraction and search with nothing downstream aware a second
 * source exists; an invented "ADB CSRN" type would have been silently excluded
 * by every one of those filters.
 */
const NOTICE_TYPE = 'Request for Expression of Interest';
/** The CMS lists open notices only, so a listed notice is live. */
const NOTICE_STATUS = 'Active';
/** The application serves English only; stated so the column means the same for every source. */
const LANGUAGE = 'English';
/** ADB's own name for this half of its tenders, as its public facet spells it. */
const PROCUREMENT_GROUP = 'Consulting Services';

/** `"Individual Consultant Selection (ICS)"` → `ICS`, the closest thing to a method code ADB publishes. */
const METHOD_CODE = /\(([A-Z][A-Z0-9/&.-]{1,20})\)\s*$/u;

const DEADLINE = /^\s*(\d{1,2}-[A-Za-z]{3}-\d{4})\s*(.*?)\s*$/u;

/**
 * The primary key an ADB notice takes; prefixed because the key space is
 * shared with the World Bank's. The rule is the contracts' (`bankNoticeId`),
 * so a notice an operator enters by its CSRN id is the row this sync updates.
 */
export function adbNoticeId(csrnId: string): string {
  return bankNoticeId('adb', csrnId);
}

/** `"15-Sep-2026 11:59 PM"` → calendar date and the Manila clock as printed. */
export function parseAdbDeadline(raw: string): {
  readonly date: string | null;
  readonly clock: string;
} {
  const text = raw.trim();
  const found = DEADLINE.exec(text);
  if (found === null) {
    return { date: parseCalendarDate(text), clock: '' };
  }
  return { date: parseCalendarDate(found[1] ?? ''), clock: (found[2] ?? '').trim() };
}

/** The consulting budget as money, when both currency and amount are readable. */
export function parseBudget(currency: string, amount: string): Money | null {
  const digits = amount.replace(/[,\s]/gu, '');
  const code = currencyCodeSchema.safeParse(currency);
  if (!code.success || !/^\d+(\.\d+)?$/u.test(digits)) {
    return null;
  }
  return { amount: Number(digits), currency: code.data };
}

const AUDIENCE_BY_TYPE: Readonly<Record<string, ConsultingAudience>> = {
  firm: 'firm',
  individual: 'individual',
};

export interface CsrnMapOptions {
  readonly countries: CountryContext;
  /**
   * Where ADB's own country filter files this notice (`placeFromAssignments`),
   * or where it is already stored when the filter was not read. Null falls
   * back to what the page itself says (`resolveCountry`).
   */
  readonly place: Placement | null;
  /** The bank's sector labels: as its sector filter files the notice, else as stored. */
  readonly sectors: readonly string[];
  /** Fallback link when the notice has no project page. */
  readonly listingUrl: string;
  /** The CMS portal a vendor applies through; where a notice with no project number is sent. */
  readonly portalUrl: string;
  /** ADB's public tender search, narrowed to the notice's project (`AdbConfig.tendersUrl`). */
  readonly tendersUrl: string;
}

/** One CSRN (listing row + every tab read) as a `SourceNotice`; null when the row has no id. */
export function mapCsrn(
  row: CsrnRow,
  record: CsrnRecord,
  options: CsrnMapOptions,
): SourceNotice | null {
  if (row.csrnId.trim() === '') {
    return null;
  }
  const detail = record.profile;
  const place =
    options.place ??
    singlePlace(
      resolveCountry(row.title, detail.countryOfAssignment, detail.agencies, options.countries),
    );
  const executing = detail.agencies.find(isExecuting) ?? detail.agencies[0];
  const deadline = parseAdbDeadline(row.deadline);
  const methodName = detail.selectionMethod.trim();
  const bodyText = composeCsrnBody(row, record);
  const listing = csrnListingValues(row);
  const audience = AUDIENCE_BY_TYPE[detail.consultantType.trim().toLowerCase()];

  return {
    id: truncate(adbNoticeId(row.csrnId), LIMITS.id),
    source: 'adb',
    noticeType: NOTICE_TYPE,
    noticeStatus: NOTICE_STATUS,
    language: LANGUAGE,
    title: row.title,
    description: firstNonBlank(
      columnText(detail.packageName, CMS_COLUMN_WIDTHS.packageName),
      row.title,
    ),
    noticeDate: parseCalendarDate(row.published),
    // The CMS publishes a deadline and a publication date, nothing that means "bids opened on".
    submissionDate: null,
    deadlineDate: deadline.date,
    deadlineTimeRaw: truncate(deadline.clock, LIMITS.deadlineTime),
    // Manila for every notice whatever the country of assignment: the listing
    // header says so and the profile repeats it. A country-derived zone would
    // close a Vanuatu (UTC+11) notice three hours early.
    deadlineTimeZoneHint: ADB_DEADLINE_ZONE,
    countries: place.countries,
    country: truncate(place.country, LIMITS.country),
    projectId: truncate(row.projectId, LIMITS.projectId),
    projectName: firstNonBlank(detail.selectionTitle, row.title),
    bidReference: truncate(detail.packageNo, LIMITS.bidReference),
    procurementGroup: PROCUREMENT_GROUP,
    procurementMethodCode: truncate(
      METHOD_CODE.exec(methodName)?.[1] ?? '',
      LIMITS.procurementMethodCode,
    ),
    procurementMethodName: truncate(methodName, LIMITS.procurementMethodName),
    contact: {
      name: truncate(detail.officerName, LIMITS.contactName),
      organization: truncate(
        firstNonBlank(detail.officerOrganization, executing?.name),
        LIMITS.contactOrganization,
      ),
      email: truncate(detail.officerEmail, LIMITS.contactEmail),
      // The CMS publishes neither for a project officer.
      phone: '',
      address: '',
      country: truncate(firstNonBlank(executing?.country, place.country), LIMITS.contactCountry),
      webUrl: truncate(row.projectUrl, LIMITS.contactWebUrl),
    },
    bodyHtml: linesToHtml(bodyText),
    bodyText,
    estimatedValue:
      parseBudget(detail.budgetCurrency, detail.budgetAmount) ??
      parseBudget(record.cost?.currency ?? '', record.cost?.total ?? ''),
    // Stated by the source, not guessed: the CSRN listing publishes consulting notices only.
    categoryHint: {
      category: 'consulting',
      rationale:
        'ADB Consulting Services Recruitment Notice (CSRN): the source publishes only consulting notices.',
    },
    audienceHint: audience ?? null,
    opportunity: csrnOpportunity(row, record, options.sectors, {
      portalUrl: options.portalUrl,
      tendersUrl: options.tendersUrl,
    }),
    attachments: record.attachments.map((attachment) => toSourceAttachment(row.csrnId, attachment)),
    // ADB's public project page is the one stable, shareable URL a CSRN has.
    sourceUrl: firstNonBlank(row.projectUrl, options.listingUrl),
    listingHash: listingHash(listing),
    contentHash: contentHash({ listing, detail: record, sectors: [...options.sectors] }),
    rawPayload: { listing, detail: record, sectors: [...options.sectors] },
  };
}

function singlePlace(country: string): Placement {
  return { country, countries: country === '' ? [] : [country] };
}
