import { Inject, Injectable } from '@nestjs/common';
import {
  ensureError,
  type NoticeSource,
  type ProjectPending,
  type ProjectResponse,
  type ProjectSummary,
  type TenderProjectDocuments,
} from '@pintell/contracts';
import { noticeListOrder, notices } from '@pintell/db/schema';
import type { TeamLeadEnrichment } from '@pintell/domain/tenders';
import { eq } from 'drizzle-orm';
import { InjectPinoLogger } from 'nestjs-pino';

import { AppError, notFound } from '../../common/errors/app-error.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import { JobsService } from '../../infrastructure/queue/jobs.service.js';
import { NoticeCatalogRepository, type NoticeRef } from '../catalog/notice-catalog.repository.js';
import { toTenderListItem } from '../catalog/notice-list.js';
import {
  toEnrichment,
  toProjectDocument,
  toProjectSummary,
  WORLD_BANK_PROJECT_ID,
} from './project.mapper.js';
import { type ProjectRecord, ProjectsRepository } from './projects.repository.js';

/** Documents a project page lists; the Bank publishes hundreds for old projects. */
const PROJECT_DOCUMENTS_LIMIT = 200;
/** Notices on a project page; the tender list filters by `projectId` for the rest. */
const PROJECT_NOTICES_LIMIT = 20;

/** The parent project with what the contact tiers read about its people. */
export interface ProjectContext {
  readonly summary: ProjectSummary;
  readonly teamLeadNames: readonly string[];
  readonly enrichment: readonly TeamLeadEnrichment[];
  /** The mirrored ESRS from its CONTACT POINT heading on, when fetched. */
  readonly esrsText: string | null;
}

type Mirrored = ProjectRecord & { readonly fetchedAt: Date };

function isMirrored(project: ProjectRecord | null): project is Mirrored {
  return project !== null && project.fetchedAt !== null;
}

/**
 * `GET /v1/projects/:id` and the project halves of the tender pages (L-05,
 * L-57). A project that is not mirrored yet is requested from the worker on
 * read — the periodic sweep only walks the focus feed, so without this a
 * project outside it would stay "pending" forever (legacy behaviour kept).
 */
@Injectable()
export class ProjectsService {
  constructor(
    private readonly projects: ProjectsRepository,
    private readonly catalog: NoticeCatalogRepository,
    @Inject(JobsService) private readonly jobs: Pick<JobsService, 'enqueue'>,
    @InjectPinoLogger(ProjectsService.name) private readonly logger: LogSink,
  ) {}

  async detail(projectId: string, requestId: string): Promise<ProjectResponse> {
    const project = await this.projects.findProject(projectId);
    if (isMirrored(project)) {
      const now = new Date();
      const where = eq(notices.projectId, projectId);
      const [leads, documents, rows, noticesTotal] = await Promise.all([
        this.projects.teamLeadsOf([projectId]),
        this.projects.documentsOf(projectId, PROJECT_DOCUMENTS_LIMIT),
        this.catalog.listRows(where, noticeListOrder(), {
          limit: PROJECT_NOTICES_LIMIT,
          offset: 0,
        }),
        this.catalog.count(where),
      ]);
      return {
        state: 'ready',
        project: {
          ...toProjectSummary(project, leads),
          documents: documents.map(toProjectDocument),
          documentsFetchedAt: project.documentsFetchedAt?.toISOString() ?? null,
          notices: rows.map((row) => toTenderListItem(row, now)),
          noticesTotal,
        },
      };
    }
    // Only a project some notice names can be requested: an arbitrary id would
    // otherwise be a way to make the worker call the Bank on anyone's behalf.
    const source = await this.projects.noticeSourceOf(projectId);
    if (source === null || !isMirrorable(source, projectId)) {
      throw notFound();
    }
    return this.requestMirror(projectId, project !== null, requestId);
  }

  /** The parent project for the tender detail, or null while it is not mirrored. */
  async context(projectId: string): Promise<ProjectContext | null> {
    const project = await this.projects.findProject(projectId);
    if (!isMirrored(project)) {
      return null;
    }
    const [leads, esrsText] = await Promise.all([
      this.projects.teamLeadsOf([projectId]),
      project.esrsPdfUrl === null ? null : this.projects.esrsContactText(project.esrsPdfUrl),
    ]);
    const summary = toProjectSummary(project, leads);
    return {
      summary,
      teamLeadNames: summary.teamLeads.map((lead) => lead.name),
      enrichment: toEnrichment(leads),
      esrsText,
    };
  }

  /** The project block of `GET /v1/tenders/:id/documents`. */
  async forTender(notice: NoticeRef, requestId: string): Promise<TenderProjectDocuments> {
    if (notice.projectId === null) {
      return { state: 'none' };
    }
    const project = await this.projects.findProject(notice.projectId);
    if (isMirrored(project)) {
      const [leads, documents] = await Promise.all([
        this.projects.teamLeadsOf([project.id]),
        this.projects.documentsOf(project.id, PROJECT_DOCUMENTS_LIMIT),
      ]);
      return {
        state: 'ready',
        project: toProjectSummary(project, leads),
        documents: documents.map(toProjectDocument),
      };
    }
    // ADB and EBRD project numbers can never resolve in the Bank's projects
    // API; answering "pending" for them would promise a mirror that never comes.
    if (!isMirrorable(notice.source, notice.projectId)) {
      return { state: 'none' };
    }
    return this.requestMirror(notice.projectId, project !== null, requestId);
  }

  /**
   * Queues `sync-project`. A row that exists but never mirrored cleanly is on
   * the worker's own retry backoff (`next_retry_at`), which a reader must not
   * bypass, so it is reported pending without a new job. A queue outage is
   * reported the same way and logged: the client polls, and the next read
   * tries again.
   */
  private async requestMirror(
    projectId: string,
    attempted: boolean,
    requestId: string,
  ): Promise<ProjectPending> {
    if (attempted) {
      return { state: 'pending', projectId, queued: false };
    }
    try {
      const job = await this.jobs.enqueue('ingest', 'sync-project', { projectId }, { requestId });
      return { state: 'pending', projectId, queued: !job.deduplicated };
    } catch (error) {
      const failure = ensureError(error);
      if (failure instanceof AppError && failure.code === 'task_dispatch_failed') {
        this.logger.warn({ err: failure, projectId }, 'project mirror not queued');
        return { state: 'pending', projectId, queued: false };
      }
      throw failure;
    }
  }
}

function isMirrorable(source: NoticeSource, projectId: string): boolean {
  return source === 'worldbank' && WORLD_BANK_PROJECT_ID.test(projectId);
}
