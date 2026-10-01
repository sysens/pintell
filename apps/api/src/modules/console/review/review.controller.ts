import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  SerializeOptions,
  type StreamableFile,
} from '@nestjs/common';
import {
  type CategoryExportQuery,
  categoryExportQuerySchema,
  type CategoryExportResponse,
  categoryExportResponseSchema,
  type CategoryImportBody,
  categoryImportBodySchema,
  type CategoryImportResult,
  categoryImportResultSchema,
  type ConsoleRequirement,
  type ConsoleRequirementListQuery,
  consoleRequirementListQuerySchema,
  type ConsoleRequirementListResponse,
  consoleRequirementListResponseSchema,
  consoleRequirementSchema,
  type ConsoleSummaryDetail,
  consoleSummaryDetailSchema,
  type ConsoleSummaryListQuery,
  consoleSummaryListQuerySchema,
  type ConsoleSummaryListResponse,
  consoleSummaryListResponseSchema,
  type CreateRequirementKeyBody,
  createRequirementKeyBodySchema,
  type MergeRequirementKeyBody,
  mergeRequirementKeyBodySchema,
  type MergeRequirementKeyResponse,
  mergeRequirementKeyResponseSchema,
  type RequirementKeyDefinition,
  requirementKeyDefinitionSchema,
  type RequirementKeyListQuery,
  requirementKeyListQuerySchema,
  type RequirementKeyListResponse,
  requirementKeyListResponseSchema,
  type RequirementNoticeListQuery,
  requirementNoticeListQuerySchema,
  type RequirementNoticeListResponse,
  requirementNoticeListResponseSchema,
  noticeIdSchema,
  type ReviewRequirementBody,
  reviewRequirementBodySchema,
  type ReviewSummaryBody,
  reviewSummaryBodySchema,
  storedRequirementKeySchema,
  type UpdateRequirementKeyBody,
  updateRequirementKeyBodySchema,
} from '@pintell/contracts';

import { RequireConsoleModule } from '../../../common/authz/access.decorators.js';
import { RateLimit } from '../../../common/rate-limit/rate-limit.policies.js';
import { Actor, type ConsoleActor } from '../shared/actor.js';
import { uuidSchema } from '../shared/ids.js';
import { CategoriesService } from './categories.service.js';
import { RequirementKeysService } from './requirement-keys.service.js';
import { RequirementsService } from './requirements.service.js';
import { SummariesService } from './summaries.service.js';

/** `Accept: text/csv` asks for the spreadsheet instead of the contract's JSON. */
function wantsCsv(accept: string | undefined): boolean {
  return accept !== undefined && /(^|,)\s*text\/csv\b/i.test(accept);
}

/**
 * Requirement audit and review, the scope-summary review queue, the key
 * vocabulary and the category round-trip.
 */
@Controller('console')
@RequireConsoleModule('review')
export class ReviewController {
  constructor(
    private readonly requirements: RequirementsService,
    private readonly keys: RequirementKeysService,
    private readonly categories: CategoriesService,
    private readonly summaries: SummariesService,
  ) {}

  @Get('requirements')
  @SerializeOptions({ schema: consoleRequirementListResponseSchema })
  listRequirements(
    @Query({ schema: consoleRequirementListQuerySchema }) query: ConsoleRequirementListQuery,
  ): Promise<ConsoleRequirementListResponse> {
    return this.requirements.list(query);
  }

  @Get('requirements/notices')
  @SerializeOptions({ schema: requirementNoticeListResponseSchema })
  requirementNotices(
    @Query({ schema: requirementNoticeListQuerySchema }) query: RequirementNoticeListQuery,
  ): Promise<RequirementNoticeListResponse> {
    return this.requirements.notices(query);
  }

  @Post('requirements/:id/review')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: consoleRequirementSchema })
  review(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: reviewRequirementBodySchema }) body: ReviewRequirementBody,
    @Actor() actor: ConsoleActor,
  ): Promise<ConsoleRequirement> {
    return this.requirements.review(id, body, actor);
  }

  @Get('summaries')
  @SerializeOptions({ schema: consoleSummaryListResponseSchema })
  listSummaries(
    @Query({ schema: consoleSummaryListQuerySchema }) query: ConsoleSummaryListQuery,
  ): Promise<ConsoleSummaryListResponse> {
    return this.summaries.list(query);
  }

  @Get('summaries/:noticeId')
  @SerializeOptions({ schema: consoleSummaryDetailSchema })
  summary(
    @Param('noticeId', { schema: noticeIdSchema }) noticeId: string,
  ): Promise<ConsoleSummaryDetail> {
    return this.summaries.detail(noticeId);
  }

  @Post('summaries/:noticeId/review')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: consoleSummaryDetailSchema })
  reviewSummary(
    @Param('noticeId', { schema: noticeIdSchema }) noticeId: string,
    @Body({ schema: reviewSummaryBodySchema }) body: ReviewSummaryBody,
    @Actor() actor: ConsoleActor,
  ): Promise<ConsoleSummaryDetail> {
    return this.summaries.review(noticeId, body, actor);
  }

  @Get('requirement-keys')
  @SerializeOptions({ schema: requirementKeyListResponseSchema })
  listKeys(
    @Query({ schema: requirementKeyListQuerySchema }) query: RequirementKeyListQuery,
  ): Promise<RequirementKeyListResponse> {
    return this.keys.list(query);
  }

  @Post('requirement-keys')
  @RateLimit('console-actions')
  @SerializeOptions({ schema: requirementKeyDefinitionSchema })
  createKey(
    @Body({ schema: createRequirementKeyBodySchema }) body: CreateRequirementKeyBody,
    @Actor() actor: ConsoleActor,
  ): Promise<RequirementKeyDefinition> {
    return this.keys.create(body, actor);
  }

  @Patch('requirement-keys/:key')
  @RateLimit('console-actions')
  @SerializeOptions({ schema: requirementKeyDefinitionSchema })
  updateKey(
    @Param('key', { schema: storedRequirementKeySchema }) key: string,
    @Body({ schema: updateRequirementKeyBodySchema }) body: UpdateRequirementKeyBody,
    @Actor() actor: ConsoleActor,
  ): Promise<RequirementKeyDefinition> {
    return this.keys.update(key, body, actor);
  }

  @Delete('requirement-keys/:key')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit('console-actions')
  removeKey(
    @Param('key', { schema: storedRequirementKeySchema }) key: string,
    @Actor() actor: ConsoleActor,
  ): Promise<void> {
    return this.keys.remove(key, actor);
  }

  @Post('requirement-keys/:key/merge')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: mergeRequirementKeyResponseSchema })
  mergeKey(
    @Param('key', { schema: storedRequirementKeySchema }) key: string,
    @Body({ schema: mergeRequirementKeyBodySchema }) body: MergeRequirementKeyBody,
    @Actor() actor: ConsoleActor,
  ): Promise<MergeRequirementKeyResponse> {
    return this.keys.merge(key, body, actor);
  }

  /** JSON by default (the contract); `Accept: text/csv` streams the award spreadsheet. */
  @Get('categories/export')
  @SerializeOptions({ schema: categoryExportResponseSchema })
  exportCategories(
    @Query({ schema: categoryExportQuerySchema }) query: CategoryExportQuery,
    @Headers('accept') accept: string | undefined,
  ): Promise<CategoryExportResponse | StreamableFile> {
    if (wantsCsv(accept)) {
      return Promise.resolve(this.categories.exportCsv(query));
    }
    return this.categories.export(query);
  }

  @Post('categories/import')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: categoryImportResultSchema })
  importCategories(
    @Body({ schema: categoryImportBodySchema }) body: CategoryImportBody,
    @Actor() actor: ConsoleActor,
  ): Promise<CategoryImportResult> {
    return this.categories.import(body, actor);
  }
}
