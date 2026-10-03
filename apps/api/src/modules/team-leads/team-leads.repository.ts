import { Injectable } from '@nestjs/common';
import type { EmailSource } from '@pintell/contracts';
import { type DatabaseHandle, qualified } from '@pintell/db';
import {
  isOpportunityNotice,
  notices,
  projects,
  projectTeamLeads,
  type TeamLeadLink,
  teamLeads,
} from '@pintell/db/schema';
import { asc, count, eq, gte, ilike, inArray, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { containsPattern } from '../experts/expert-filters.js';

export interface TeamLeadRecord {
  readonly key: string;
  readonly name: string;
  readonly title: string | null;
  readonly unit: string | null;
  readonly dutyStation: string | null;
  readonly email: string | null;
  readonly emailSource: EmailSource | null;
  readonly emailConfidence: number | null;
  readonly summary: string | null;
  readonly bio: string | null;
  readonly profileUrl: string | null;
  readonly bankPageUrl: string | null;
  readonly photoUrl: string | null;
  readonly links: readonly TeamLeadLink[];
  readonly bankPageCheckedAt: Date | null;
  readonly enrichedAt: Date | null;
}

export interface LedProjectRecord {
  readonly id: string;
  readonly name: string | null;
  readonly country: string | null;
  readonly status: string | null;
  readonly implementingAgency: string | null;
  readonly totalAmountUsd: string | null;
  readonly projectUrl: string | null;
}

/** One roster row: the lead and how much of the mirror they account for. */
export interface RosterRecord {
  readonly key: string;
  readonly name: string;
  readonly title: string | null;
  readonly unit: string | null;
  readonly dutyStation: string | null;
  readonly email: string | null;
  readonly emailSource: EmailSource | null;
  readonly checkedAt: Date | null;
  readonly projects: number;
  readonly openNotices: number;
}

/** Projects on one page; the Bank's most prolific leads run a few dozen. */
export const LED_PROJECTS_LIMIT = 100;

/** Open opportunities first, then newest — "is any of it open right now?" first. */
export function openFirstOrder(now: Date): SQL[] {
  return [
    sql`(${isOpportunityNotice()} and ${gte(notices.deadlineAt, now)}) desc`,
    sql`${notices.noticeDate} desc nulls last`,
    sql`${notices.id} desc`,
  ];
}

@Injectable()
export class TeamLeadsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async find(key: string): Promise<TeamLeadRecord | null> {
    const [row] = await this.database.db
      .select({
        key: teamLeads.slug,
        name: teamLeads.name,
        title: teamLeads.title,
        unit: teamLeads.unit,
        dutyStation: teamLeads.dutyStation,
        email: teamLeads.email,
        emailSource: teamLeads.emailSource,
        emailConfidence: teamLeads.emailConfidence,
        summary: teamLeads.summary,
        bio: teamLeads.bio,
        profileUrl: teamLeads.profileUrl,
        bankPageUrl: teamLeads.bankPageUrl,
        photoUrl: teamLeads.photoUrl,
        links: teamLeads.links,
        bankPageCheckedAt: teamLeads.bankPageCheckedAt,
        enrichedAt: teamLeads.enrichedAt,
      })
      .from(teamLeads)
      .where(eq(teamLeads.slug, key))
      .limit(1);
    return row ?? null;
  }

  /**
   * The roster (legacy `GET /api/team-leads/`): looked-up leads first — NULLs
   * last, or every enriched profile would sink under the ones nobody has
   * checked yet — then by name. Counts are correlated subqueries over one page.
   */
  roster(
    q: string | undefined,
    page: { readonly limit: number; readonly offset: number },
    now: Date,
  ): Promise<RosterRecord[]> {
    const checkedAt = sql<Date | null>`coalesce(${teamLeads.bankPageCheckedAt}, ${teamLeads.enrichedAt})`;
    const ledBy = sql`select ${projectTeamLeads.projectId} from ${projectTeamLeads} where ${projectTeamLeads.teamLeadSlug} = ${teamLeads.slug}`;
    return this.database.db
      .select({
        key: teamLeads.slug,
        name: teamLeads.name,
        title: teamLeads.title,
        unit: teamLeads.unit,
        dutyStation: teamLeads.dutyStation,
        email: teamLeads.email,
        emailSource: teamLeads.emailSource,
        checkedAt: checkedAt.mapWith(teamLeads.enrichedAt),
        projects: sql<number>`(select count(*) from ${projectTeamLeads} where ${projectTeamLeads.teamLeadSlug} = ${qualified(teamLeads.slug)})::int`,
        openNotices: sql<number>`(select count(*) from ${notices} where ${notices.projectId} in (${ledBy}) and ${isOpportunityNotice()} and ${gte(notices.deadlineAt, now)})::int`,
      })
      .from(teamLeads)
      .where(q === undefined ? undefined : ilike(teamLeads.name, containsPattern(q)))
      .orderBy(sql`${checkedAt} desc nulls last`, asc(teamLeads.name), asc(teamLeads.slug))
      .limit(page.limit)
      .offset(page.offset);
  }

  async rosterCount(q: string | undefined): Promise<number> {
    const [row] = await this.database.db
      .select({ value: count() })
      .from(teamLeads)
      .where(q === undefined ? undefined : ilike(teamLeads.name, containsPattern(q)));
    return row?.value ?? 0;
  }

  /** Every mirrored project naming this lead (`project_team_leads_team_lead_idx`). */
  projectsLedBy(key: string): Promise<LedProjectRecord[]> {
    return this.database.db
      .select({
        id: projects.id,
        name: projects.name,
        country: projects.country,
        status: projects.status,
        implementingAgency: projects.implementingAgency,
        totalAmountUsd: projects.totalAmountUsd,
        projectUrl: projects.projectUrl,
      })
      .from(projectTeamLeads)
      .innerJoin(projects, eq(projects.id, projectTeamLeads.projectId))
      .where(eq(projectTeamLeads.teamLeadSlug, key))
      .orderBy(sql`${projects.boardApprovalDate} desc nulls last`, projects.id)
      .limit(LED_PROJECTS_LIMIT);
  }

  /** Notices of those projects, and how many are open, in one aggregate. */
  async noticeCounts(
    projectIds: readonly string[],
    now: Date,
  ): Promise<{ readonly notices: number; readonly open: number }> {
    if (projectIds.length === 0) {
      return { notices: 0, open: 0 };
    }
    const [row] = await this.database.db
      .select({
        notices: sql<number>`count(*)::int`,
        open: sql<number>`(count(*) filter (where ${isOpportunityNotice()} and ${gte(notices.deadlineAt, now)}))::int`,
      })
      .from(notices)
      .where(inArray(notices.projectId, [...projectIds]));
    return row ?? { notices: 0, open: 0 };
  }
}
