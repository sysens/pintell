import type { ProfileLink, TeamLeadDetail, TeamLeadRow, TenderListItem } from '@pintell/contracts';
import { teamLeadUrlSlug } from '@pintell/domain/tenders';

import {
  countryOrNull,
  emailOrNull,
  httpUrlOrNull,
  moneyOrNull,
  slugOrNull,
  textOrNull,
} from '../catalog/wire.js';
import type { LedProjectRecord, RosterRecord, TeamLeadRecord } from './team-leads.repository.js';

/** Every team lead in the mirror is Bank staff: the projects feed names no one else. */
const ORGANIZATION = 'World Bank';

function links(lead: TeamLeadRecord): ProfileLink[] {
  return lead.links.flatMap((link) => {
    const url = httpUrlOrNull(link.url);
    const kind = link.kind.trim().slice(0, 32);
    return url === null || kind === '' ? [] : [{ url, kind }];
  });
}

function confidence(value: number | null): number | null {
  return value === null || !Number.isFinite(value) ? null : Math.min(1, Math.max(0, value));
}

/**
 * Professional facts only: title, unit, duty station, a work address with its
 * provenance (a `pattern` address is a labelled candidate, never presented as
 * confirmed), public professional links and the Bank's own portrait URL.
 */
export function toTeamLeadDetail(
  requestedSlug: string,
  lead: TeamLeadRecord,
  projects: readonly LedProjectRecord[],
  notices: readonly TenderListItem[],
  counts: { readonly notices: number; readonly open: number },
): TeamLeadDetail {
  const email = emailOrNull(lead.email);
  return {
    slug: slugOrNull(teamLeadUrlSlug(lead.key)) ?? requestedSlug,
    name: lead.name,
    title: textOrNull(lead.title),
    unit: textOrNull(lead.unit),
    countryOffice: textOrNull(lead.dutyStation),
    organization: ORGANIZATION,
    workEmail: email,
    emailSource: email === null ? null : lead.emailSource,
    emailConfidence: email === null ? null : confidence(lead.emailConfidence),
    profileUrl: httpUrlOrNull(lead.profileUrl),
    bankPageUrl: httpUrlOrNull(lead.bankPageUrl),
    bio: textOrNull(lead.bio),
    photoUrl: httpUrlOrNull(lead.photoUrl),
    links: links(lead),
    summary: textOrNull(lead.summary),
    checkedAt: (lead.bankPageCheckedAt ?? lead.enrichedAt)?.toISOString() ?? null,
    stats: { projects: projects.length, notices: counts.notices, openNotices: counts.open },
    projects: projects.map((project) => ({
      id: project.id,
      name: textOrNull(project.name) ?? project.id,
      country: countryOrNull(project.country),
      status: textOrNull(project.status),
      implementingAgency: textOrNull(project.implementingAgency),
      totalAmount: moneyOrNull(project.totalAmountUsd, 'USD'),
      projectUrl: httpUrlOrNull(project.projectUrl),
    })),
    notices: [...notices],
  };
}

/** A roster row, or null when the stored key cannot become a URL slug (never linked to). */
export function toTeamLeadRow(record: RosterRecord): TeamLeadRow | null {
  const slug = slugOrNull(teamLeadUrlSlug(record.key));
  if (slug === null) {
    return null;
  }
  const email = emailOrNull(record.email);
  return {
    slug,
    name: record.name,
    title: textOrNull(record.title),
    unit: textOrNull(record.unit),
    countryOffice: textOrNull(record.dutyStation),
    workEmail: email,
    emailSource: email === null ? null : record.emailSource,
    checkedAt: record.checkedAt?.toISOString() ?? null,
    projects: record.projects,
    openNotices: record.openNotices,
  };
}
