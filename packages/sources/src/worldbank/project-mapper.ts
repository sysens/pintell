import type { JsonObject, JsonValue, Sector } from '@pintell/contracts';

import { parseCalendarDate } from '../shared/dates.js';
import { cleanText, firstNonBlank } from '../shared/text.js';
import { worldBankSectorKeys } from './sectors.js';

const PROJECT_PAGE = 'https://projects.worldbank.org/en/projects-operations/project-detail/';

/** The project's public page, for a record that does not name its own. */
export function projectPageUrl(projectId: string): string {
  return `${PROJECT_PAGE}${encodeURIComponent(projectId)}`;
}

/** What the projects API (v2, or v3 for a project v2 no longer carries) says about a project. */
export interface WorldBankProject {
  readonly projectId: string;
  readonly name: string;
  readonly country: string;
  readonly status: string;
  readonly lendingInstrument: string;
  readonly implementingAgency: string;
  /** As published: one name or several, comma-separated. */
  readonly teamLead: string;
  readonly sectors: readonly string[];
  /** Pintell's keys for `sectors` (`worldBankSectorKeys`). */
  readonly sectorKeys: readonly Sector[];
  readonly themes: readonly string[];
  /** The amount exactly as displayed upstream (`"20,000,000"`). */
  readonly totalAmountDisplay: string;
  /** Decimal strings in USD, exact — never floats. */
  readonly totalAmountUsd: string | null;
  readonly commitmentAmountUsd: string | null;
  readonly boardApprovalDate: string | null;
  readonly closingDate: string | null;
  readonly projectUrl: string;
  readonly rawPayload: JsonObject;
}

/** One published document of a project. */
export interface WorldBankProjectDocument {
  readonly guid: string;
  readonly projectId: string;
  readonly title: string;
  readonly docType: string;
  readonly docDate: string | null;
  readonly language: string;
  readonly pdfUrl: string;
  readonly textUrl: string;
  readonly pageUrl: string;
}

/** The Appraisal Environmental and Social Review Summary among a project's documents. */
export interface EsrsSummary {
  readonly guid: string;
  readonly title: string;
  readonly pdfUrl: string;
  readonly pageUrl: string;
  readonly date: string | null;
  /** `ESRSA02670`, read from the title; blank when the title carries none. */
  readonly reportNo: string;
}

/** Upstream labels the ESRS document type exactly like this. */
export const ESRS_DOC_TYPE = 'Environmental and Social Review Summary';

/** The procurement plan: what a borrower means to buy, and when (Forecasting reads it). */
export const PROCUREMENT_PLAN_DOC_TYPE = 'Procurement Plan';

/**
 * The project documents worth mirroring when project documents are mirrored
 * at all: the plans and the appraisal a bidder reads, not the audits, letters
 * and status reports that make up most of a project's library.
 */
export const READABLE_PROJECT_DOC_TYPES: readonly string[] = [
  PROCUREMENT_PLAN_DOC_TYPE,
  'Project Appraisal Document',
  'Project Information Document',
  'Project Paper',
  'Environmental and Social Commitment Plan',
];

/** `"20,000,000"` / `"$1.5"` as an exact decimal string, or null. */
export function parseUsdAmount(value: JsonValue | undefined): string | null {
  const text = cleanText(value).replace(/[,$\s]/gu, '');
  if (!/^-?\d+(\.\d+)?$/u.test(text)) {
    return null;
  }
  return text.replace(/^(-?)0+(?=\d)/u, '$1');
}

/** Flattens upstream's `[{"Name": "…"}]` (or plain string list) into names. */
function names(value: JsonValue | undefined): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => {
      if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
        return cleanText(item.Name ?? item.name);
      }
      return cleanText(item);
    })
    .filter((name) => name !== '');
}

function asObject(value: JsonValue | undefined): JsonObject | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

/** v3's `major_sectors: [{ major_sector: { sectors: [{ sector_name }] } }]` as sector names. */
function majorSectorNames(value: JsonValue | undefined): string[] {
  const found = new Set<string>();
  for (const entry of Array.isArray(value) ? value : []) {
    const sectors = asObject(asObject(entry)?.major_sector)?.sectors;
    for (const sector of Array.isArray(sectors) ? sectors : []) {
      const name = cleanText(asObject(sector)?.sector_name);
      if (name !== '') {
        found.add(name);
      }
    }
  }
  return [...found];
}

/** A project record's sector names: v2's `sector` list, else v3's nested `major_sectors`. */
export function projectSectorNames(record: JsonObject): string[] {
  return Array.isArray(record.sector)
    ? names(record.sector)
    : majorSectorNames(record.major_sectors);
}

/**
 * The project record as plain fields, from either API version: v3 lists team
 * leads and sectors differently and has no commitment total or page URL of its
 * own. Fails soft: an odd field becomes blank, never an error.
 */
export function mapProject(projectId: string, record: JsonObject): WorldBankProject {
  const sectors = projectSectorNames(record);
  return {
    projectId,
    name: cleanText(record.project_name),
    country: cleanText(record.countryshortname, 255),
    status: cleanText(record.status, 64),
    lendingInstrument: cleanText(record.lendinginstr, 255),
    implementingAgency: cleanText(record.impagency),
    teamLead: Array.isArray(record.teamleadname)
      ? names(record.teamleadname).join(', ')
      : cleanText(record.teamleadname),
    sectors,
    sectorKeys: worldBankSectorKeys(sectors),
    themes: names(record.theme ?? record.theme_list),
    totalAmountDisplay: cleanText(record.totalamt, 64),
    totalAmountUsd: parseUsdAmount(record.totalamt),
    commitmentAmountUsd: parseUsdAmount(record.totalcommamt ?? record.curr_total_commitment),
    boardApprovalDate: parseCalendarDate(cleanText(record.boardapprovaldate)),
    closingDate: parseCalendarDate(cleanText(record.closingdate)),
    projectUrl: firstNonBlank(cleanText(record.url, 500), projectPageUrl(projectId)),
    rawPayload: record,
  };
}

/** One document record, or null when it has no id to be stored under. */
export function mapDocument(
  record: JsonObject,
  projectId: string,
): WorldBankProjectDocument | null {
  const guid = firstNonBlank(cleanText(record.guid, 64), cleanText(record.id, 64));
  if (guid === '') {
    return null;
  }
  return {
    guid,
    projectId,
    title: firstNonBlank(cleanText(record.display_title), cleanText(record.docna)),
    docType: cleanText(record.docty, 255),
    docDate: parseCalendarDate(cleanText(record.docdt)),
    language: cleanText(record.lang, 64),
    pdfUrl: cleanText(record.pdfurl, 1000),
    textUrl: cleanText(record.txturl, 1000),
    pageUrl: cleanText(record.url, 1000),
  };
}

const ESRS_MARKER = ESRS_DOC_TYPE.toLowerCase();

/**
 * The Appraisal ESRS, newest first.
 *
 * Matched on upstream's document type first, falling back to the title
 * because a few projects file it under a generic type. Undated documents rank
 * after dated ones — the legacy sort put them first, so an undated draft could
 * displace the current summary.
 */
export function pickEsrs(documents: readonly WorldBankProjectDocument[]): EsrsSummary | null {
  const candidates = documents.filter(
    (doc) =>
      doc.docType.toLowerCase().includes(ESRS_MARKER) ||
      doc.title.toLowerCase().includes(ESRS_MARKER),
  );
  const appraisal = candidates.filter((doc) => doc.title.toLowerCase().includes('appraisal'));
  const pool = appraisal.length > 0 ? appraisal : candidates;
  const [best] = [...pool].sort((left, right) =>
    compareDatesDescending(left.docDate, right.docDate),
  );
  if (best === undefined) {
    return null;
  }
  return {
    guid: best.guid,
    title: best.title,
    pdfUrl: best.pdfUrl,
    pageUrl: best.pageUrl,
    date: best.docDate,
    reportNo: extractEsrsReportNo(best.title),
  };
}

function compareDatesDescending(left: string | null, right: string | null): number {
  if (left === right) {
    return 0;
  }
  if (left === null) {
    return 1;
  }
  if (right === null) {
    return -1;
  }
  return left < right ? 1 : -1;
}

/** A report number such as `ESRSA02670` out of a document title, upper-cased; blank when none. */
export function extractEsrsReportNo(title: string): string {
  return /\b(ESRS[A-Z]?\d{3,})\b/iu.exec(title)?.[1]?.toUpperCase() ?? '';
}
