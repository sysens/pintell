import type {
  ConsoleProjectProfile,
  ConsoleTeamLead,
  EmailSource,
  EsrsSummary,
} from '@pintell/contracts';
import { projects, teamLeads } from '@pintell/db/schema';

import { emailOrNull, textOrNull } from '../../catalog/wire.js';
import { numericOrNull, safeHttpUrl } from '../shared/sql.js';

/*
 * The mirrored project and its team leads as the explorer shows them
 * read-only (legacy admin ProjectProfile and TeamLeadProfile), bookkeeping
 * included: when the mirror last succeeded, how often it failed and when it
 * retries is what an operator checks when a project page looks stale.
 */

/** Columns `ExplorerService.project` reads: the name and country, then the profile. */
export const projectColumns = {
  name: projects.name,
  country: projects.country,
  status: projects.status,
  lendingInstrument: projects.lendingInstrument,
  implementingAgency: projects.implementingAgency,
  teamLeadRaw: projects.teamLeadRaw,
  sectors: projects.sectors,
  themes: projects.themes,
  totalAmountDisplay: projects.totalAmountDisplay,
  totalAmountUsd: projects.totalAmountUsd,
  commitmentAmountUsd: projects.commitmentAmountUsd,
  boardApprovalDate: projects.boardApprovalDate,
  closingDate: projects.closingDate,
  esrsReportNo: projects.esrsReportNo,
  esrsDate: projects.esrsDate,
  esrsTitle: projects.esrsTitle,
  esrsPdfUrl: projects.esrsPdfUrl,
  esrsPageUrl: projects.esrsPageUrl,
  documentsCount: projects.documentsCount,
  projectUrl: projects.projectUrl,
  fetchedAt: projects.fetchedAt,
  documentsFetchedAt: projects.documentsFetchedAt,
  lastAttemptAt: projects.lastAttemptAt,
  lastError: projects.lastError,
  errorCount: projects.errorCount,
  nextRetryAt: projects.nextRetryAt,
};

export interface ProjectRow {
  readonly name: string | null;
  readonly country: string | null;
  readonly status: string | null;
  readonly lendingInstrument: string | null;
  readonly implementingAgency: string | null;
  readonly teamLeadRaw: string | null;
  readonly sectors: string[];
  readonly themes: string[];
  readonly totalAmountDisplay: string | null;
  readonly totalAmountUsd: string | null;
  readonly commitmentAmountUsd: string | null;
  readonly boardApprovalDate: string | null;
  readonly closingDate: string | null;
  readonly esrsReportNo: string | null;
  readonly esrsDate: string | null;
  readonly esrsTitle: string | null;
  readonly esrsPdfUrl: string | null;
  readonly esrsPageUrl: string | null;
  readonly documentsCount: number;
  readonly projectUrl: string | null;
  readonly fetchedAt: Date | null;
  readonly documentsFetchedAt: Date | null;
  readonly lastAttemptAt: Date | null;
  readonly lastError: string | null;
  readonly errorCount: number;
  readonly nextRetryAt: Date | null;
}

/** The ESRS block when any of it was mirrored; titled by its report number when untitled. */
function esrsOf(row: ProjectRow): EsrsSummary | null {
  if (row.esrsTitle === null && row.esrsPdfUrl === null && row.esrsPageUrl === null) {
    return null;
  }
  return {
    title: textOrNull(row.esrsTitle) ?? textOrNull(row.esrsReportNo) ?? 'ESRS',
    reportNo: textOrNull(row.esrsReportNo),
    date: row.esrsDate,
    pdfUrl: safeHttpUrl(row.esrsPdfUrl),
    pageUrl: safeHttpUrl(row.esrsPageUrl),
  };
}

const nonBlank = (values: readonly string[]): string[] =>
  values.filter((value) => value.trim() !== '');

export function toConsoleProjectProfile(row: ProjectRow): ConsoleProjectProfile {
  return {
    status: row.status,
    lendingInstrument: row.lendingInstrument,
    implementingAgency: row.implementingAgency,
    teamLeadRaw: row.teamLeadRaw,
    sectors: nonBlank(row.sectors),
    themes: nonBlank(row.themes),
    totalAmountDisplay: row.totalAmountDisplay,
    totalAmountUsd: numericOrNull(row.totalAmountUsd),
    commitmentAmountUsd: numericOrNull(row.commitmentAmountUsd),
    boardApprovalDate: row.boardApprovalDate,
    closingDate: row.closingDate,
    esrs: esrsOf(row),
    documentsCount: Math.max(0, row.documentsCount),
    projectUrl: safeHttpUrl(row.projectUrl),
    fetchedAt: row.fetchedAt?.toISOString() ?? null,
    documentsFetchedAt: row.documentsFetchedAt?.toISOString() ?? null,
    lastAttemptAt: row.lastAttemptAt?.toISOString() ?? null,
    lastError: row.lastError,
    errorCount: Math.max(0, row.errorCount),
    nextRetryAt: row.nextRetryAt?.toISOString() ?? null,
  };
}

/** Columns `toConsoleTeamLead` reads; the query orders them as `teamleadname` listed them. */
export const teamLeadColumns = {
  slug: teamLeads.slug,
  name: teamLeads.name,
  title: teamLeads.title,
  unit: teamLeads.unit,
  dutyStation: teamLeads.dutyStation,
  email: teamLeads.email,
  emailSource: teamLeads.emailSource,
  emailConfidence: teamLeads.emailConfidence,
  profileUrl: teamLeads.profileUrl,
  bankPageUrl: teamLeads.bankPageUrl,
  bankPageCheckedAt: teamLeads.bankPageCheckedAt,
  enrichedAt: teamLeads.enrichedAt,
};

export interface TeamLeadRow {
  readonly slug: string;
  readonly name: string;
  readonly title: string | null;
  readonly unit: string | null;
  readonly dutyStation: string | null;
  readonly email: string | null;
  readonly emailSource: EmailSource | null;
  readonly emailConfidence: number | null;
  readonly profileUrl: string | null;
  readonly bankPageUrl: string | null;
  readonly bankPageCheckedAt: Date | null;
  readonly enrichedAt: Date | null;
}

export function toConsoleTeamLead(row: TeamLeadRow): ConsoleTeamLead {
  const email = emailOrNull(row.email);
  const confidence = row.emailConfidence;
  return {
    slug: row.slug,
    name: row.name,
    title: row.title,
    unit: row.unit,
    dutyStation: row.dutyStation,
    email,
    // An address the contract cannot carry has no source to report either.
    emailSource: email === null ? null : row.emailSource,
    emailConfidence: confidence === null ? null : Math.min(1, Math.max(0, confidence)),
    profileUrl: safeHttpUrl(row.profileUrl),
    bankPageUrl: safeHttpUrl(row.bankPageUrl),
    bankPageCheckedAt: row.bankPageCheckedAt?.toISOString() ?? null,
    enrichedAt: row.enrichedAt?.toISOString() ?? null,
  };
}
