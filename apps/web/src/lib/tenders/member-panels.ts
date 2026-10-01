import 'server-only';

import type { ApiClient } from '@pintell/api-client';
import type {
  ProjectDetail,
  TenderDocuments,
  TenderExperts,
  TenderFull,
  TenderRequirements,
  TenderScopeSummary,
} from '@pintell/contracts';

import { createServerApi } from '@/lib/api/server';
import { settle } from '@/lib/observability';

/** What the member blocks of the opportunity page read besides the tender itself. */
export interface MemberPanels {
  requirements: TenderRequirements | null;
  summary: TenderScopeSummary | null;
  experts: TenderExperts | null;
  documents: TenderDocuments | null;
  /** The parent project with its other notices; null when it is not mirrored. */
  project: ProjectDetail | null;
}

async function mirroredProject(api: ApiClient, tender: TenderFull): Promise<ProjectDetail | null> {
  // Only a mirrored project is asked for: reading an unmirrored one would queue its mirror.
  if (tender.project === null) {
    return null;
  }
  const response = await api.projects.get(tender.project.id);
  return response.state === 'ready' ? response.project : null;
}

/**
 * The member panels of one tender, read in parallel with the viewer's session.
 * Each is an extra: one that fails leaves its block out and is reported, the
 * page still renders.
 */
export async function loadMemberPanels(tender: TenderFull): Promise<MemberPanels> {
  const api = await createServerApi({ access: 'member' });
  const [requirements, summary, experts, documents, project] = await Promise.all([
    settle('tender.requirements', api.compliance.requirements(tender.id)),
    settle('tender.summary', api.compliance.summary(tender.id)),
    settle('tender.experts', api.tenders.experts(tender.id)),
    settle('tender.documents', api.tenders.documents(tender.id)),
    settle('tender.project', mirroredProject(api, tender)),
  ]);
  return { requirements, summary, experts, documents, project };
}
