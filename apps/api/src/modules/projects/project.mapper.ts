import type { EsrsSummary, ProjectDocument, ProjectSummary, TeamLeadRef } from '@pintell/contracts';
import {
  classifyProfessionalLink,
  splitTeamLeadNames,
  type TeamLeadEnrichment,
  teamLeadUrlSlug,
} from '@pintell/domain/tenders';

import {
  countryOrNull,
  emailOrNull,
  httpUrlOrNull,
  isoDateOrNull,
  moneyOrNull,
  slugOrNull,
  textOrNull,
} from '../catalog/wire.js';
import type {
  ProjectDocumentRecord,
  ProjectRecord,
  TeamLeadRecord,
} from './projects.repository.js';

/** Bank project ids (`P123456`); anything else cannot be mirrored from the projects API. */
export const WORLD_BANK_PROJECT_ID = /^P\d{4,10}$/;

function strings(values: readonly string[]): string[] {
  return values.filter((value) => value.trim() !== '');
}

function esrsOf(project: ProjectRecord): EsrsSummary | null {
  if (project.esrsTitle === null && project.esrsPdfUrl === null && project.esrsPageUrl === null) {
    return null;
  }
  return {
    title: textOrNull(project.esrsTitle) ?? textOrNull(project.esrsReportNo) ?? 'ESRS',
    reportNo: textOrNull(project.esrsReportNo),
    date: isoDateOrNull(project.esrsDate),
    pdfUrl: httpUrlOrNull(project.esrsPdfUrl),
    pageUrl: httpUrlOrNull(project.esrsPageUrl),
  };
}

/**
 * The accountable staff in published order. Parsed rows (with a profile
 * page) when the mirror has split the feed's string; the bare names
 * otherwise, so a project mirrored before the split still names its people.
 */
export function teamLeadRefs(
  project: ProjectRecord,
  leads: readonly TeamLeadRecord[],
): TeamLeadRef[] {
  if (leads.length > 0) {
    return leads.map((lead) => ({ name: lead.name, slug: slugOrNull(teamLeadUrlSlug(lead.key)) }));
  }
  return splitTeamLeadNames(project.teamLeadRaw).map((name) => ({ name, slug: null }));
}

export function toProjectSummary(
  project: ProjectRecord,
  leads: readonly TeamLeadRecord[],
): ProjectSummary {
  return {
    id: project.id,
    source: project.source,
    name: textOrNull(project.name) ?? project.id,
    description: textOrNull(project.description),
    country: countryOrNull(project.country),
    status: textOrNull(project.status),
    lendingInstrument: textOrNull(project.lendingInstrument),
    implementingAgency: textOrNull(project.implementingAgency),
    teamLeads: teamLeadRefs(project, leads),
    sectors: strings(project.sectors),
    sectorKeys: [...project.sectorKeys],
    themes: strings(project.themes),
    contactEmail: emailOrNull(project.contactEmail),
    totalAmount: moneyOrNull(project.totalAmountUsd, 'USD'),
    commitmentAmount: moneyOrNull(project.commitmentAmountUsd, 'USD'),
    boardApprovalDate: isoDateOrNull(project.boardApprovalDate),
    closingDate: isoDateOrNull(project.closingDate),
    documentsCount: Math.max(0, project.documentsCount),
    projectUrl: httpUrlOrNull(project.projectUrl),
    esrs: esrsOf(project),
    fetchedAt: project.fetchedAt?.toISOString() ?? null,
  };
}

export function toProjectDocument(document: ProjectDocumentRecord): ProjectDocument {
  return {
    id: document.id.slice(0, 128),
    title: textOrNull(document.title) ?? document.id,
    type: textOrNull(document.docType),
    date: isoDateOrNull(document.docDate),
    language: textOrNull(document.language),
    pdfUrl: httpUrlOrNull(document.pdfUrl),
    textUrl: httpUrlOrNull(document.textUrl),
    pageUrl: httpUrlOrNull(document.url),
  };
}

/** What web search stored about each lead, in the shape the contact tiers read. */
export function toEnrichment(leads: readonly TeamLeadRecord[]): TeamLeadEnrichment[] {
  return leads.map((lead) => ({
    name: lead.name,
    title: lead.title,
    unit: lead.unit,
    countryOffice: lead.dutyStation,
    workEmail: emailOrNull(lead.email),
    emailSource: lead.emailSource,
    profileUrl: lead.profileUrl,
    links: lead.links.flatMap((link) => classifyProfessionalLink(link.url) ?? []),
  }));
}
