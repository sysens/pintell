import { Injectable } from '@nestjs/common';
import type {
  ConsoleDocumentListQuery,
  ExplorerProjectListQuery,
  ExtractionLayer,
  ExtractionRunStatus,
} from '@pintell/contracts';
import { type DatabaseHandle, qualified } from '@pintell/db';
import {
  documents,
  extractionRuns,
  isOpenOpportunity,
  noticeDocuments,
  noticeListOrder,
  notices,
  projects,
  requirements,
} from '@pintell/db/schema';
import { and, asc, countDistinct, desc, eq, inArray, isNull, type SQL, sql } from 'drizzle-orm';

import { toLimitOffset } from '../../../common/http/pagination.js';
import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import {
  requirementColumns,
  requirementReviewer,
  type RequirementRow,
} from '../review/requirement-rows.js';
import { countAll } from '../shared/sql.js';
import { documentColumns, type DocumentRow } from './document-rows.js';
import {
  documentListConditions,
  linkedToNotice,
  projectListConditions,
} from './explorer-conditions.js';
import type { AwardBidderRow, AwardRow, ExpertPositionRow, RunRow } from './notice-records.js';
import { projectColumns, type ProjectRow, type TeamLeadRow } from './project-records.js';
import {
  selectAward,
  selectAwardBidders,
  selectExpertPositions,
  selectNoticeRuns,
  selectTeamLeads,
} from './record-queries.js';

/** Bounds on the drill-down lists: a detail screen is not a paged list. */
const MAX_PROJECT_NOTICES = 200;
const MAX_NOTICE_DOCUMENTS = 100;
const MAX_DOCUMENT_REQUIREMENTS = 200;
const MAX_EXPERT_POSITIONS = 200;
const MAX_AWARD_BIDDERS = 200;

export interface ProjectListRow {
  readonly projectId: string;
  readonly name: string | null;
  readonly country: string | null;
  readonly notices: number;
  readonly openNotices: number;
  readonly latestPublishedOn: string | null;
}

export interface ProjectNoticeRow {
  readonly noticeId: string;
  readonly title: string | null;
  readonly noticeType: string | null;
  readonly noticeStatus: string | null;
  readonly deadlineAt: Date | null;
  readonly publishedOn: string | null;
  readonly deadlineDate: string | null;
  readonly requirements: number;
  readonly documents: number;
}

export interface LatestRunRow {
  readonly layers: ExtractionLayer[];
  readonly status: ExtractionRunStatus;
  readonly createdAt: Date;
}

const publicDocumentCount =
  sql<number>`(select count(*) from ${noticeDocuments} inner join ${documents} on ${documents.id} = ${noticeDocuments.documentId} where ${noticeDocuments.noticeId} = ${qualified(notices.id)} and ${documents.ownerOrganizationId} is null)`.mapWith(
    Number,
  );
const publicRequirementCount =
  sql<number>`(select count(*) from ${requirements} where ${requirements.noticeId} = ${qualified(notices.id)} and ${requirements.ownerOrganizationId} is null)`.mapWith(
    Number,
  );

/** The drill-down project → notice → document → requirement (L-47) and the documents list. */
@Injectable()
export class ExplorerRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  /** `focus` narrows to the product's corpus (`focusProjectCondition`); null lists every project. */
  async projects(
    query: ExplorerProjectListQuery,
    now: Date,
    focus: SQL | null,
  ): Promise<{ rows: ProjectListRow[]; total: number }> {
    const where = and(...projectListConditions(query, focus));
    const { limit, offset } = toLimitOffset(query);
    const open = isOpenOpportunity(now);
    const [rows, totals] = await Promise.all([
      this.database.db
        .select({
          projectId: sql<string>`${notices.projectId}`,
          name: sql<string | null>`coalesce(max(${projects.name}), max(${notices.projectName}))`,
          country: sql<string | null>`coalesce(max(${projects.country}), max(${notices.country}))`,
          notices: countAll(),
          openNotices: countAll(open),
          latestPublishedOn: sql<string | null>`max(${notices.noticeDate})`,
        })
        .from(notices)
        .leftJoin(projects, eq(projects.id, notices.projectId))
        .where(where)
        .groupBy(notices.projectId)
        .orderBy(sql`max(${notices.noticeDate}) desc nulls last`, asc(notices.projectId))
        .limit(limit)
        .offset(offset),
      this.database.db
        .select({ count: countDistinct(notices.projectId) })
        .from(notices)
        .leftJoin(projects, eq(projects.id, notices.projectId))
        .where(where),
    ]);
    return { rows, total: totals[0]?.count ?? 0 };
  }

  /** Public documents and requirements per project, for one page of projects. */
  async projectCounts(
    projectIds: readonly string[],
  ): Promise<{ documents: Map<string, number>; requirements: Map<string, number> }> {
    if (projectIds.length === 0) {
      return { documents: new Map(), requirements: new Map() };
    }
    const ids = [...projectIds];
    const [documentRows, requirementRows] = await Promise.all([
      this.database.db
        .select({
          projectId: sql<string>`${notices.projectId}`,
          count: countDistinct(noticeDocuments.documentId),
        })
        .from(noticeDocuments)
        .innerJoin(notices, eq(notices.id, noticeDocuments.noticeId))
        .innerJoin(documents, eq(documents.id, noticeDocuments.documentId))
        .where(and(inArray(notices.projectId, ids), isNull(documents.ownerOrganizationId)))
        .groupBy(notices.projectId),
      this.database.db
        .select({ projectId: sql<string>`${notices.projectId}`, count: countAll() })
        .from(requirements)
        .innerJoin(notices, eq(notices.id, requirements.noticeId))
        .where(and(inArray(notices.projectId, ids), isNull(requirements.ownerOrganizationId)))
        .groupBy(notices.projectId),
    ]);
    return {
      documents: new Map(documentRows.map((row) => [row.projectId, row.count])),
      requirements: new Map(requirementRows.map((row) => [row.projectId, row.count])),
    };
  }

  async project(id: string): Promise<ProjectRow | null> {
    const [row] = await this.database.db
      .select(projectColumns)
      .from(projects)
      .where(eq(projects.id, id))
      .limit(1);
    return row ?? null;
  }

  async projectNotices(projectId: string): Promise<ProjectNoticeRow[]> {
    return this.database.db
      .select({
        noticeId: notices.id,
        title: notices.title,
        noticeType: notices.noticeType,
        noticeStatus: notices.noticeStatus,
        deadlineAt: notices.deadlineAt,
        publishedOn: notices.noticeDate,
        deadlineDate: notices.deadlineDate,
        requirements: publicRequirementCount,
        documents: publicDocumentCount,
      })
      .from(notices)
      .where(eq(notices.projectId, projectId))
      .orderBy(...noticeListOrder())
      .limit(MAX_PROJECT_NOTICES);
  }

  /** The notice's newest public extraction run, for its progress badge. */
  async latestRun(noticeId: string): Promise<LatestRunRow | null> {
    const [row] = await this.database.db
      .select({
        layers: extractionRuns.layers,
        status: extractionRuns.status,
        createdAt: extractionRuns.createdAt,
      })
      .from(extractionRuns)
      .where(and(eq(extractionRuns.noticeId, noticeId), isNull(extractionRuns.ownerOrganizationId)))
      .orderBy(desc(extractionRuns.createdAt))
      .limit(1);
    return row ?? null;
  }

  /** Every run over the notice, private uploads included; one more than `limit` shows truncation. */
  noticeRuns(noticeId: string, limit: number): Promise<RunRow[]> {
    return selectNoticeRuns(this.database.db, noticeId, limit);
  }

  noticeExpertPositions(noticeId: string): Promise<ExpertPositionRow[]> {
    return selectExpertPositions(this.database.db, noticeId, MAX_EXPERT_POSITIONS);
  }

  noticeAward(noticeId: string): Promise<AwardRow | null> {
    return selectAward(this.database.db, noticeId);
  }

  noticeAwardBidders(noticeId: string): Promise<AwardBidderRow[]> {
    return selectAwardBidders(this.database.db, noticeId, MAX_AWARD_BIDDERS);
  }

  projectTeamLeads(projectId: string): Promise<TeamLeadRow[]> {
    return selectTeamLeads(this.database.db, projectId);
  }

  async noticeRequirementCount(noticeId: string): Promise<number> {
    const [row] = await this.database.db
      .select({ count: countAll() })
      .from(requirements)
      .where(eq(requirements.noticeId, noticeId));
    return row?.count ?? 0;
  }

  async noticeDocuments(noticeId: string): Promise<DocumentRow[]> {
    return this.database.db
      .select(documentColumns)
      .from(documents)
      .where(linkedToNotice(noticeId))
      .orderBy(desc(documents.createdAt), asc(documents.id))
      .limit(MAX_NOTICE_DOCUMENTS);
  }

  async document(id: string): Promise<DocumentRow | null> {
    const [row] = await this.database.db
      .select(documentColumns)
      .from(documents)
      .where(eq(documents.id, id))
      .limit(1);
    return row ?? null;
  }

  async documentRequirements(documentId: string): Promise<RequirementRow[]> {
    return this.database.db
      .select(requirementColumns)
      .from(requirements)
      .innerJoin(notices, eq(notices.id, requirements.noticeId))
      .leftJoin(requirementReviewer, eq(requirementReviewer.id, requirements.reviewedByUserId))
      .where(eq(requirements.sourceDocumentId, documentId))
      .orderBy(asc(requirements.createdAt), asc(requirements.id))
      .limit(MAX_DOCUMENT_REQUIREMENTS);
  }

  /** `searchPrivateLinks`: `q` may match the links of private uploads (platform admins). */
  async documentList(
    query: ConsoleDocumentListQuery,
    searchPrivateLinks: boolean,
  ): Promise<{ rows: DocumentRow[]; total: number }> {
    const where = and(...documentListConditions(query, searchPrivateLinks));
    const { limit, offset } = toLimitOffset(query);
    const [rows, totals] = await Promise.all([
      this.database.db
        .select(documentColumns)
        .from(documents)
        .where(where)
        .orderBy(desc(documents.createdAt), asc(documents.id))
        .limit(limit)
        .offset(offset),
      this.database.db.select({ count: countAll() }).from(documents).where(where),
    ]);
    return { rows, total: totals[0]?.count ?? 0 };
  }
}
