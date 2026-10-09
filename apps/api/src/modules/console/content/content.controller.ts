import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  SerializeOptions,
} from '@nestjs/common';
import {
  type ConsoleDocumentListQuery,
  consoleDocumentListQuerySchema,
  type ConsoleDocumentListResponse,
  consoleDocumentListResponseSchema,
  type ConsoleNoticeDetail,
  consoleNoticeDetailSchema,
  type ConsoleNoticeListQuery,
  consoleNoticeListQuerySchema,
  type ConsoleNoticeListResponse,
  consoleNoticeListResponseSchema,
  type ConsoleNoticeOptions,
  consoleNoticeOptionsSchema,
  type ExplorerDocumentDetail,
  explorerDocumentDetailSchema,
  type ExplorerNoticeDetail,
  explorerNoticeDetailSchema,
  type ExplorerNoticeRuns,
  explorerNoticeRunsSchema,
  type ExplorerProjectDocumentsQuery,
  explorerProjectDocumentsQuerySchema,
  type ExplorerProjectDetail,
  explorerProjectDetailSchema,
  type ExplorerProjectListQuery,
  explorerProjectListQuerySchema,
  type ExplorerProjectListResponse,
  explorerProjectListResponseSchema,
  noticeIdSchema,
  projectIdSchema,
  type ResanitizeResult,
  resanitizeResultSchema,
} from '@pintell/contracts';

import { CurrentPrincipal } from '../../../common/auth/auth.decorators.js';
import type { Principal } from '../../../common/auth/principal.js';
import { RequireConsoleModule } from '../../../common/authz/access.decorators.js';
import { RateLimit } from '../../../common/rate-limit/rate-limit.policies.js';
import { Actor, type ConsoleActor } from '../shared/actor.js';
import { uuidSchema } from '../shared/ids.js';
import { ExplorerService } from './explorer.service.js';
import { NoticesService } from './notices.service.js';

/** Explorer drill-down (L-47) with the stored records behind each level. */
@Controller('console/explorer')
@RequireConsoleModule('explorer')
export class ExplorerController {
  constructor(private readonly explorer: ExplorerService) {}

  @Get('projects')
  @SerializeOptions({ schema: explorerProjectListResponseSchema })
  projects(
    @Query({ schema: explorerProjectListQuerySchema }) query: ExplorerProjectListQuery,
  ): Promise<ExplorerProjectListResponse> {
    return this.explorer.projects(query);
  }

  @Get('projects/:id')
  @SerializeOptions({ schema: explorerProjectDetailSchema })
  project(@Param('id', { schema: projectIdSchema }) id: string): Promise<ExplorerProjectDetail> {
    return this.explorer.project(id);
  }

  @Get('projects/:id/documents')
  @SerializeOptions({ schema: consoleDocumentListResponseSchema })
  projectDocuments(
    @Param('id', { schema: projectIdSchema }) id: string,
    @Query({ schema: explorerProjectDocumentsQuerySchema }) query: ExplorerProjectDocumentsQuery,
    @CurrentPrincipal() principal: Principal,
  ): Promise<ConsoleDocumentListResponse> {
    return this.explorer.documents({ ...query, projectId: id }, principal);
  }

  @Get('notices/:id')
  @SerializeOptions({ schema: explorerNoticeDetailSchema })
  notice(
    @Param('id', { schema: noticeIdSchema }) id: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<ExplorerNoticeDetail> {
    return this.explorer.notice(id, principal);
  }

  /** Model spend and token counts: the compliance module on top of the explorer. */
  @Get('notices/:id/runs')
  @RequireConsoleModule('compliance')
  @SerializeOptions({ schema: explorerNoticeRunsSchema })
  noticeRuns(@Param('id', { schema: noticeIdSchema }) id: string): Promise<ExplorerNoticeRuns> {
    return this.explorer.runs(id);
  }

  @Get('documents/:id')
  @SerializeOptions({ schema: explorerDocumentDetailSchema })
  document(
    @Param('id', { schema: uuidSchema }) id: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<ExplorerDocumentDetail> {
    return this.explorer.document(id, principal);
  }
}

/** Stored documents with their fetch and parse bookkeeping. */
@Controller('console/documents')
@RequireConsoleModule('documents')
export class DocumentsController {
  constructor(private readonly explorer: ExplorerService) {}

  @Get()
  @SerializeOptions({ schema: consoleDocumentListResponseSchema })
  list(
    @Query({ schema: consoleDocumentListQuerySchema }) query: ConsoleDocumentListQuery,
    @CurrentPrincipal() principal: Principal,
  ): Promise<ConsoleDocumentListResponse> {
    return this.explorer.documents(query, principal);
  }
}

/** Notices with raw and sanitised bodies, and the re-sanitise action (L-48). */
@Controller('console/notices')
@RequireConsoleModule('notices')
export class NoticesController {
  constructor(private readonly notices: NoticesService) {}

  @Get()
  @SerializeOptions({ schema: consoleNoticeListResponseSchema })
  list(
    @Query({ schema: consoleNoticeListQuerySchema }) query: ConsoleNoticeListQuery,
  ): Promise<ConsoleNoticeListResponse> {
    return this.notices.list(query);
  }

  /** Before `:id`: a static segment must not be read as a notice id. */
  @Get('options')
  @SerializeOptions({ schema: consoleNoticeOptionsSchema })
  options(): Promise<ConsoleNoticeOptions> {
    return this.notices.options();
  }

  @Get(':id')
  @SerializeOptions({ schema: consoleNoticeDetailSchema })
  detail(@Param('id', { schema: noticeIdSchema }) id: string): Promise<ConsoleNoticeDetail> {
    return this.notices.detail(id);
  }

  @Post(':id/resanitize')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: resanitizeResultSchema })
  resanitize(
    @Param('id', { schema: noticeIdSchema }) id: string,
    @Actor() actor: ConsoleActor,
  ): Promise<ResanitizeResult> {
    return this.notices.resanitize(id, actor);
  }
}
