import { Inject, Injectable } from '@nestjs/common';
import type {
  ConsoleDocumentListQuery,
  ConsoleDocumentListResponse,
  ConsoleNoticeAward,
  ConsoleRequirement,
  ExplorerDocumentDetail,
  ExplorerNoticeDetail,
  ExplorerNoticeRuns,
  ExplorerProjectDetail,
  ExplorerProjectListQuery,
  ExplorerProjectListResponse,
  ExtractionProgress,
} from '@pintell/contracts';
import { groupCountries, tenderStage } from '@pintell/domain/tenders';
import { InjectPinoLogger } from 'nestjs-pino';

import { notFound } from '../../../common/errors/app-error.js';
import { buildPage } from '../../../common/http/pagination.js';
import type { LogSink } from '../../../common/logging/log-sink.js';
import { toConsoleRequirement, type RequirementRow } from '../review/requirement-rows.js';
import { PermissionsService } from '../../../infrastructure/authz/permissions.service.js';
import { type ConsoleSettings, InjectConsoleSettings } from '../shared/console-settings.js';
import { type DocumentRow, toConsoleDocument } from './document-rows.js';
import { focusProjectCondition } from './explorer-conditions.js';
import { ExplorerRepository, type LatestRunRow } from './explorer.repository.js';
import {
  toConsoleExpertPosition,
  toConsoleExtractionRun,
  toConsoleNoticeAward,
} from './notice-records.js';
import { toConsoleNotice } from './notice-rows.js';
import { NoticesRepository } from './notices.repository.js';
import { toConsoleProjectProfile, toConsoleTeamLead } from './project-records.js';

/** Runs the notice view lists; older ones are reported as truncated, not dropped silently. */
export const MAX_NOTICE_RUNS = 50;

export function extractionProgress(run: LatestRunRow | null): ExtractionProgress {
  if (run === null) {
    return { state: 'none', layers: [], lastRunAt: null };
  }
  // A degraded pass stored what its other layers read: done, not failed.
  const state = run.status === 'ok' || run.status === 'degraded' ? 'done' : run.status;
  return { state, layers: run.layers, lastRunAt: run.createdAt.toISOString() };
}

export type ExplorerReads = Pick<
  ExplorerRepository,
  | 'projects'
  | 'projectCounts'
  | 'project'
  | 'projectNotices'
  | 'projectTeamLeads'
  | 'latestRun'
  | 'noticeRuns'
  | 'noticeDocuments'
  | 'noticeRequirementCount'
  | 'noticeExpertPositions'
  | 'noticeAward'
  | 'noticeAwardBidders'
  | 'document'
  | 'documentRequirements'
  | 'documentList'
>;
export type NoticeLookup = Pick<NoticesRepository, 'find'>;

/** The operator a document is shown to; their role decides whether private links show. */
export interface ConsoleViewer {
  readonly userId: string;
}

/** Explorer drill-down (L-47) and the documents list. */
@Injectable()
export class ExplorerService {
  constructor(
    @Inject(ExplorerRepository) private readonly explorer: ExplorerReads,
    @Inject(NoticesRepository) private readonly notices: NoticeLookup,
    @InjectConsoleSettings() private readonly settings: Pick<ConsoleSettings, 'focusGroup'>,
    @InjectPinoLogger(ExplorerService.name) private readonly logger: LogSink,
    @Inject(PermissionsService)
    private readonly permissions: Pick<PermissionsService, 'isPlatformAdmin'>,
  ) {}

  /** `scope=focus` (the default) lists projects with an open focus-group opportunity. */
  async projects(
    query: ExplorerProjectListQuery,
    now: Date = new Date(),
  ): Promise<ExplorerProjectListResponse> {
    const focus =
      query.scope === 'all'
        ? null
        : focusProjectCondition(now, groupCountries(this.settings.focusGroup));
    const { rows, total } = await this.explorer.projects(query, now, focus);
    const counts = await this.explorer.projectCounts(rows.map((row) => row.projectId));
    const items = rows.map((row) => ({
      projectId: row.projectId,
      name: row.name,
      country: row.country,
      notices: row.notices,
      openNotices: row.openNotices,
      documents: counts.documents.get(row.projectId) ?? 0,
      requirements: counts.requirements.get(row.projectId) ?? 0,
      latestPublishedOn: row.latestPublishedOn,
    }));
    return buildPage(items, query, { total, isEstimate: false });
  }

  async project(id: string, now: Date = new Date()): Promise<ExplorerProjectDetail> {
    const [project, notices, teamLeads] = await Promise.all([
      this.explorer.project(id),
      this.explorer.projectNotices(id),
      this.explorer.projectTeamLeads(id),
    ]);
    if (project === null && notices.length === 0) {
      throw notFound('The project does not exist.');
    }
    return {
      projectId: id,
      name: project?.name ?? null,
      country: project?.country ?? null,
      profile: project === null ? null : toConsoleProjectProfile(project),
      teamLeads: teamLeads.map(toConsoleTeamLead),
      notices: notices.map((notice) => ({
        noticeId: notice.noticeId,
        title: notice.title ?? '',
        noticeType: notice.noticeType ?? '',
        stage: tenderStage(
          {
            noticeType: notice.noticeType,
            deadlineAt: notice.deadlineAt,
            noticeStatus: notice.noticeStatus,
          },
          now,
        ),
        publishedOn: notice.publishedOn,
        deadlineDate: notice.deadlineDate,
        requirements: notice.requirements,
        documents: notice.documents,
      })),
    };
  }

  async notice(
    id: string,
    viewer: ConsoleViewer,
    now: Date = new Date(),
  ): Promise<ExplorerNoticeDetail> {
    const [notice, run, documents, requirements, positions, award] = await Promise.all([
      this.notices.find(id),
      this.explorer.latestRun(id),
      this.explorer.noticeDocuments(id),
      this.explorer.noticeRequirementCount(id),
      this.explorer.noticeExpertPositions(id),
      this.award(id),
    ]);
    if (notice === null) {
      throw notFound('The notice does not exist.');
    }
    const reveal = await this.revealsPrivateLinks(documents, viewer);
    return {
      notice: toConsoleNotice(notice, now),
      extraction: extractionProgress(run),
      documents: documents.map((row) => toConsoleDocument(row, reveal)),
      requirements,
      expertPositions: positions.map(toConsoleExpertPosition),
      award,
    };
  }

  /** The notice's run history, newest first: what each pass read, produced and cost. */
  async runs(id: string): Promise<ExplorerNoticeRuns> {
    const [notice, rows] = await Promise.all([
      this.notices.find(id),
      this.explorer.noticeRuns(id, MAX_NOTICE_RUNS + 1),
    ]);
    if (notice === null) {
      throw notFound('The notice does not exist.');
    }
    return {
      items: rows.slice(0, MAX_NOTICE_RUNS).map(toConsoleExtractionRun),
      truncated: rows.length > MAX_NOTICE_RUNS,
    };
  }

  async document(id: string, viewer: ConsoleViewer): Promise<ExplorerDocumentDetail> {
    const [document, requirements] = await Promise.all([
      this.explorer.document(id),
      this.explorer.documentRequirements(id),
    ]);
    if (document === null) {
      throw notFound('The document does not exist.');
    }
    const reveal = await this.revealsPrivateLinks([document], viewer);
    return {
      document: toConsoleDocument(document, reveal),
      requirements: this.describeAll(requirements),
    };
  }

  async documents(
    query: ConsoleDocumentListQuery,
    viewer: ConsoleViewer,
  ): Promise<ConsoleDocumentListResponse> {
    // Text search may match links, so whether private ones count is decided first.
    const searching = query.q !== undefined;
    const searchPrivateLinks = searching && (await this.permissions.isPlatformAdmin(viewer.userId));
    const { rows, total } = await this.explorer.documentList(query, searchPrivateLinks);
    const reveal = searching ? searchPrivateLinks : await this.revealsPrivateLinks(rows, viewer);
    return buildPage(
      rows.map((row) => toConsoleDocument(row, reveal)),
      query,
      { total, isEstimate: false },
    );
  }

  /** Whether the viewer sees private uploads' links; Permify is asked only when one is listed. */
  private async revealsPrivateLinks(
    rows: readonly DocumentRow[],
    viewer: ConsoleViewer,
  ): Promise<boolean> {
    if (!rows.some((row) => row.ownerOrganizationId !== null)) {
      return false;
    }
    return this.permissions.isPlatformAdmin(viewer.userId);
  }

  /** Null unless the award body was parsed; bidders arrive in role and published order. */
  private async award(noticeId: string): Promise<ConsoleNoticeAward | null> {
    const [award, bidders] = await Promise.all([
      this.explorer.noticeAward(noticeId),
      this.explorer.noticeAwardBidders(noticeId),
    ]);
    return award === null ? null : toConsoleNoticeAward(award, bidders);
  }

  /** Rows whose stored expression no longer validates are logged and left out. */
  private describeAll(rows: readonly RequirementRow[]): ConsoleRequirement[] {
    return rows.flatMap((row) => {
      const requirement = toConsoleRequirement(row);
      if (requirement === null) {
        this.logger.warn({ requirementId: row.id }, 'stored requirement expression is invalid');
        return [];
      }
      return [requirement];
    });
  }
}
