import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  SerializeOptions,
} from '@nestjs/common';
import {
  type ConsoleExpert,
  type ConsoleExpertListResponse,
  consoleExpertListResponseSchema,
  consoleExpertSchema,
  type CreateExpertCategoryBody,
  createExpertCategoryBodySchema,
  type DeleteExpertCategoryResponse,
  deleteExpertCategoryResponseSchema,
  type ExpertCategory,
  type ExpertCategoryListResponse,
  expertCategoryListResponseSchema,
  expertCategorySchema,
  type ExpertInput,
  expertInputSchema,
  type ExpertListQuery,
  expertListQuerySchema,
  type ExpertMatchQuery,
  expertMatchQuerySchema,
  type ExpertMatchResponse,
  expertMatchResponseSchema,
  type ExpertPhotoUploadBody,
  expertPhotoUploadBodySchema,
  type ExpertPhotoUploadTicket,
  expertPhotoUploadTicketSchema,
  type GetOrCreateTermBody,
  getOrCreateTermBodySchema,
  type GetOrCreateTermResponse,
  getOrCreateTermResponseSchema,
  type Locale,
  type TermListQuery,
  termListQuerySchema,
  type TermListResponse,
  termListResponseSchema,
  type UpdateExpertCategoryBody,
  updateExpertCategoryBodySchema,
} from '@pintell/contracts';
import { z } from 'zod';

import { RequireConsoleModule } from '../../../common/authz/access.decorators.js';
import { RequestLocale } from '../../../common/http/locale.js';
import { RateLimit } from '../../../common/rate-limit/rate-limit.policies.js';
import { Actor, type ConsoleActor } from '../shared/actor.js';
import { uuidSchema } from '../shared/ids.js';
import { ExpertCategoriesService } from './expert-categories.service.js';
import { ExpertsQueryService } from './experts-query.service.js';
import { ExpertsService } from './experts.service.js';
import { TermsService } from './terms.service.js';

/** Optional: the expert being edited, so the photo slot is bound to it (`new` otherwise). */
const photoUploadQuerySchema = z.object({ expertId: uuidSchema.optional() });
type PhotoUploadQuery = z.infer<typeof photoUploadQuerySchema>;

/** Expert directory curation (L-52..L-55); names follow `?lang=` / `Accept-Language`. */
@Controller('console')
@RequireConsoleModule('experts')
export class ExpertsController {
  constructor(
    private readonly queries: ExpertsQueryService,
    private readonly experts: ExpertsService,
    private readonly categories: ExpertCategoriesService,
    private readonly terms: TermsService,
  ) {}

  @Get('experts')
  @SerializeOptions({ schema: consoleExpertListResponseSchema })
  list(
    @Query({ schema: expertListQuerySchema }) query: ExpertListQuery,
    @RequestLocale() locale: Locale,
  ): Promise<ConsoleExpertListResponse> {
    return this.queries.list(query, locale);
  }

  @Get('experts/match')
  @SerializeOptions({ schema: expertMatchResponseSchema })
  match(
    @Query({ schema: expertMatchQuerySchema }) query: ExpertMatchQuery,
    @RequestLocale() locale: Locale,
  ): Promise<ExpertMatchResponse> {
    return this.queries.match(query, locale);
  }

  @Post('experts/photo-upload')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: expertPhotoUploadTicketSchema })
  photoUpload(
    @Body({ schema: expertPhotoUploadBodySchema }) body: ExpertPhotoUploadBody,
    @Query({ schema: photoUploadQuerySchema }) query: PhotoUploadQuery,
  ): Promise<ExpertPhotoUploadTicket> {
    return this.experts.photoTicket(body, query.expertId ?? null);
  }

  @Get('experts/:id')
  @SerializeOptions({ schema: consoleExpertSchema })
  detail(
    @Param('id', { schema: uuidSchema }) id: string,
    @RequestLocale() locale: Locale,
  ): Promise<ConsoleExpert> {
    return this.queries.detail(id, locale);
  }

  @Post('experts')
  @RateLimit('console-actions')
  @SerializeOptions({ schema: consoleExpertSchema })
  create(
    @Body({ schema: expertInputSchema }) body: ExpertInput,
    @Actor() actor: ConsoleActor,
    @RequestLocale() locale: Locale,
  ): Promise<ConsoleExpert> {
    return this.experts.create(body, actor, locale);
  }

  @Put('experts/:id')
  @RateLimit('console-actions')
  @SerializeOptions({ schema: consoleExpertSchema })
  replace(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: expertInputSchema }) body: ExpertInput,
    @Actor() actor: ConsoleActor,
    @RequestLocale() locale: Locale,
  ): Promise<ConsoleExpert> {
    return this.experts.replace(id, body, actor, locale);
  }

  @Delete('experts/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit('console-actions')
  remove(
    @Param('id', { schema: uuidSchema }) id: string,
    @Actor() actor: ConsoleActor,
  ): Promise<void> {
    return this.experts.remove(id, actor);
  }

  @Get('expert-categories')
  @SerializeOptions({ schema: expertCategoryListResponseSchema })
  listCategories(@RequestLocale() locale: Locale): Promise<ExpertCategoryListResponse> {
    return this.categories.list(locale);
  }

  @Post('expert-categories')
  @RateLimit('console-actions')
  @SerializeOptions({ schema: expertCategorySchema })
  createCategory(
    @Body({ schema: createExpertCategoryBodySchema }) body: CreateExpertCategoryBody,
    @Actor() actor: ConsoleActor,
    @RequestLocale() locale: Locale,
  ): Promise<ExpertCategory> {
    return this.categories.create(body, actor, locale);
  }

  @Patch('expert-categories/:id')
  @RateLimit('console-actions')
  @SerializeOptions({ schema: expertCategorySchema })
  updateCategory(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateExpertCategoryBodySchema }) body: UpdateExpertCategoryBody,
    @Actor() actor: ConsoleActor,
    @RequestLocale() locale: Locale,
  ): Promise<ExpertCategory> {
    return this.categories.update(id, body, actor, locale);
  }

  @Delete('expert-categories/:id')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: deleteExpertCategoryResponseSchema })
  removeCategory(
    @Param('id', { schema: uuidSchema }) id: string,
    @Actor() actor: ConsoleActor,
    @RequestLocale() locale: Locale,
  ): Promise<DeleteExpertCategoryResponse> {
    return this.categories.remove(id, actor, locale);
  }

  @Get('terms')
  @SerializeOptions({ schema: termListResponseSchema })
  listTerms(
    @Query({ schema: termListQuerySchema }) query: TermListQuery,
  ): Promise<TermListResponse> {
    return this.terms.list(query);
  }

  @Post('terms')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: getOrCreateTermResponseSchema })
  getOrCreateTerm(
    @Body({ schema: getOrCreateTermBodySchema }) body: GetOrCreateTermBody,
    @Actor() actor: ConsoleActor,
  ): Promise<GetOrCreateTermResponse> {
    return this.terms.getOrCreate(body, actor);
  }
}
