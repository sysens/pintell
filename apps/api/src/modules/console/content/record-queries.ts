import type { Executor } from '@pintell/db';
import {
  awardBidders,
  contractAwards,
  expertPositions,
  expertTypes,
  extractionRuns,
  projectTeamLeads,
  teamLeads,
} from '@pintell/db/schema';
import { asc, desc, eq } from 'drizzle-orm';

import {
  type AwardBidderRow,
  awardBidderColumns,
  awardColumns,
  type AwardRow,
  type ExpertPositionRow,
  expertPositionColumns,
  runColumns,
  type RunRow,
} from './notice-records.js';
import { teamLeadColumns, type TeamLeadRow } from './project-records.js';

/*
 * Reads behind the explorer's read-only records, kept apart from
 * `ExplorerRepository` (which delegates here) so each file stays one concern.
 * Every list is bounded: a detail screen is not a paged list.
 */

/** Runs over one notice, newest first; `limit` rows at most. */
export function selectNoticeRuns(db: Executor, noticeId: string, limit: number): Promise<RunRow[]> {
  return db
    .select(runColumns)
    .from(extractionRuns)
    .where(eq(extractionRuns.noticeId, noticeId))
    .orderBy(desc(extractionRuns.createdAt), desc(extractionRuns.id))
    .limit(limit);
}

/** Expert positions read from one notice, in the order extraction wrote them. */
export function selectExpertPositions(
  db: Executor,
  noticeId: string,
  limit: number,
): Promise<ExpertPositionRow[]> {
  return db
    .select(expertPositionColumns)
    .from(expertPositions)
    .leftJoin(expertTypes, eq(expertTypes.slug, expertPositions.roleSlug))
    .where(eq(expertPositions.noticeId, noticeId))
    .orderBy(asc(expertPositions.createdAt), asc(expertPositions.id))
    .limit(limit);
}

export async function selectAward(db: Executor, noticeId: string): Promise<AwardRow | null> {
  const [row] = await db
    .select(awardColumns)
    .from(contractAwards)
    .where(eq(contractAwards.noticeId, noticeId))
    .limit(1);
  return row ?? null;
}

/** Bidders of one award: roles in enum order (awarded, evaluated, rejected), then as published. */
export function selectAwardBidders(
  db: Executor,
  noticeId: string,
  limit: number,
): Promise<AwardBidderRow[]> {
  return db
    .select(awardBidderColumns)
    .from(awardBidders)
    .where(eq(awardBidders.noticeId, noticeId))
    .orderBy(asc(awardBidders.role), asc(awardBidders.position))
    .limit(limit);
}

/** The project's team leads in the order upstream listed them. */
export function selectTeamLeads(db: Executor, projectId: string): Promise<TeamLeadRow[]> {
  return db
    .select(teamLeadColumns)
    .from(projectTeamLeads)
    .innerJoin(teamLeads, eq(teamLeads.slug, projectTeamLeads.teamLeadSlug))
    .where(eq(projectTeamLeads.projectId, projectId))
    .orderBy(asc(projectTeamLeads.position), asc(teamLeads.name));
}
