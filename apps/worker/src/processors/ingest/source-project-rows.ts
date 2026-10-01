import type { SourceProject } from '@pintell/sources';

import type { ProjectDocumentInsert, ProjectUpdate } from './project-rows.js';

/**
 * numeric(18,2) holds sixteen integer digits; a larger figure is a parse
 * artefact and would fail the whole write.
 */
const MAX_AMOUNT = 1e16;

function text(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function amount(value: number | null): string | null {
  return value === null || !Number.isFinite(value) || Math.abs(value) >= MAX_AMOUNT
    ? null
    : value.toFixed(2);
}

/**
 * The columns a `SourceProject` states. A list the source left empty is left
 * out rather than written empty, so a registry read that carries no sector
 * labels keeps the ones the notices stated.
 */
function stated(project: SourceProject): ProjectUpdate {
  return {
    source: project.source,
    name: text(project.name),
    description: text(project.description),
    country: text(project.country),
    status: text(project.status),
    implementingAgency: text(project.implementingAgency),
    // The accountable officer, where the World Bank's team leads also go.
    teamLeadRaw: text(project.officerName),
    contactEmail: text(project.officerEmail),
    ...(project.sectorLabels.length === 0 ? {} : { sectors: [...project.sectorLabels] }),
    ...(project.sectors.length === 0 ? {} : { sectorKeys: [...project.sectors] }),
    commitmentAmountUsd: amount(project.commitmentUsd),
    boardApprovalDate: project.approvalDate,
    closingDate: project.closingDate,
    projectUrl: text(project.projectUrl),
  };
}

/**
 * A project as its notices state it: shown until, or instead of, a registry
 * record. `documents_fetched_at` stays null — the mark of a project no
 * registry has answered for yet.
 */
export function statedProjectRow(project: SourceProject, now: Date): ProjectUpdate {
  return { ...stated(project), fetchedAt: now };
}

/** A project mirrored from its bank's registry, with the retry bookkeeping cleared. */
export function mirroredProjectRow(project: SourceProject, now: Date): ProjectUpdate {
  const documents = project.documents ?? [];
  return {
    ...stated(project),
    fetchedAt: now,
    lastAttemptAt: now,
    lastError: null,
    errorCount: 0,
    nextRetryAt: null,
    ...(project.documents === null
      ? {}
      : { documentsCount: documents.length, documentsFetchedAt: now }),
  };
}

export function sourceProjectDocumentRows(
  project: SourceProject,
  now: Date,
): ProjectDocumentInsert[] {
  return (project.documents ?? []).map((document) => ({
    id: document.id,
    projectId: project.id,
    title: text(document.title),
    docType: text(document.type),
    docDate: document.date,
    url: document.isFile ? null : document.url,
    pdfUrl: document.isFile ? document.url : null,
    textUrl: null,
    language: text(document.language),
    fetchedAt: now,
  }));
}
