import type { projectDocuments, projects } from '@pintell/db/schema';
import { deriveWorkEmail, splitTeamLeadNames, teamLeadKey } from '@pintell/domain/tenders';
import type { ProjectSyncResult } from '@pintell/sources/worldbank';

export type ProjectInsert = typeof projects.$inferInsert;
/** Every column a sync writes; the key is passed apart so it can never be updated. */
export type ProjectUpdate = Omit<ProjectInsert, 'id' | 'createdAt'>;
export type ProjectDocumentInsert = typeof projectDocuments.$inferInsert;

/** A team lead named on a project, keyed the way `team_leads.slug` stores people. */
export interface NamedTeamLead {
  readonly key: string;
  readonly name: string;
  readonly position: number;
  /** The staff address pattern (Mohini Kak → mkak@worldbank.org); never shown as confirmed. */
  readonly patternEmail: string | null;
}

/**
 * numeric(18,2) holds sixteen integer digits (PostgreSQL rounds the fraction);
 * a longer figure is a parse artefact and would fail the whole write.
 */
const USD_AMOUNT = /^-?\d{1,16}(\.\d+)?$/;

function amount(value: string | null): string | null {
  return value !== null && USD_AMOUNT.test(value) ? value : null;
}

function text(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/**
 * The `projects` row after an attempt. The retry bookkeeping is written
 * whatever happened (a failure arms the widening backoff, success clears it);
 * `fetched_at` only moves on a clean mirror, and the ESRS and document count
 * only when the documents were actually read.
 */
export function projectRow(result: ProjectSyncResult, now: Date): ProjectUpdate {
  const { attempt, project } = result;
  const row: ProjectUpdate = {
    lastAttemptAt: attempt.attemptedAt,
    lastError: attempt.lastError === '' ? null : attempt.lastError,
    errorCount: attempt.errorCount,
    nextRetryAt: attempt.nextRetryAt,
    ...(result.failure === null ? { fetchedAt: now } : {}),
  };
  if (project === null) {
    return row;
  }
  const metadata: ProjectUpdate = {
    name: text(project.name),
    country: text(project.country),
    status: text(project.status),
    lendingInstrument: text(project.lendingInstrument),
    implementingAgency: text(project.implementingAgency),
    teamLeadRaw: text(project.teamLead),
    sectors: [...project.sectors],
    sectorKeys: [...project.sectorKeys],
    themes: [...project.themes],
    totalAmountDisplay: text(project.totalAmountDisplay),
    totalAmountUsd: amount(project.totalAmountUsd),
    commitmentAmountUsd: amount(project.commitmentAmountUsd),
    boardApprovalDate: project.boardApprovalDate,
    closingDate: project.closingDate,
    projectUrl: text(project.projectUrl),
  };
  const documents: ProjectUpdate =
    result.documents === null
      ? {}
      : {
          documentsCount: result.documents.length,
          documentsFetchedAt: now,
          esrsReportNo: result.esrs === null ? null : text(result.esrs.reportNo),
          esrsDate: result.esrs?.date ?? null,
          esrsTitle: result.esrs === null ? null : text(result.esrs.title),
          esrsPdfUrl: result.esrs === null ? null : text(result.esrs.pdfUrl),
          esrsPageUrl: result.esrs === null ? null : text(result.esrs.pageUrl),
        };
  return { ...row, ...metadata, ...documents };
}

export function projectDocumentRows(result: ProjectSyncResult, now: Date): ProjectDocumentInsert[] {
  return (result.documents ?? []).map((document) => ({
    id: document.guid,
    projectId: result.projectId,
    title: text(document.title),
    docType: text(document.docType),
    docDate: document.docDate,
    url: text(document.pageUrl),
    pdfUrl: text(document.pdfUrl),
    textUrl: text(document.textUrl),
    language: text(document.language),
    fetchedAt: now,
  }));
}

/**
 * The people in upstream `teamleadname` ("A, B"), in published order, one per
 * key: the same person spelled twice on one project is one row.
 */
export function namedTeamLeads(teamLeadRaw: string): NamedTeamLead[] {
  const seen = new Set<string>();
  const leads: NamedTeamLead[] = [];
  for (const name of splitTeamLeadNames(teamLeadRaw)) {
    const key = teamLeadKey(name);
    if (key === '' || seen.has(key)) {
      continue;
    }
    seen.add(key);
    leads.push({
      key,
      name,
      position: leads.length,
      patternEmail: deriveWorkEmail(name)?.email ?? null,
    });
  }
  return leads;
}
