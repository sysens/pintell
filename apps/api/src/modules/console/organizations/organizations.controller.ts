import {
  Body,
  Controller,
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
  type BulkOrganizationReviewBody,
  bulkOrganizationReviewBodySchema,
  type BulkOrganizationReviewResponse,
  bulkOrganizationReviewResponseSchema,
  type ConsoleOrganizationDetail,
  consoleOrganizationDetailSchema,
  type ConsoleOrganizationListQuery,
  consoleOrganizationListQuerySchema,
  type ConsoleOrganizationListResponse,
  consoleOrganizationListResponseSchema,
  type ConsoleVendorProfile,
  consoleVendorProfileSchema,
  idSchema,
  type OrganizationQuestionsQuery,
  organizationQuestionsQuerySchema,
  type OrganizationQuestionsResponse,
  organizationQuestionsResponseSchema,
  type QuotaPolicy,
  type QuotaPolicyBody,
  quotaPolicyBodySchema,
  quotaPolicySchema,
  type UpdateConsoleOrganizationBody,
  updateConsoleOrganizationBodySchema,
} from '@pintell/contracts';

import { RequireConsoleModule } from '../../../common/authz/access.decorators.js';
import { RateLimit } from '../../../common/rate-limit/rate-limit.policies.js';
import { Actor, type ConsoleActor } from '../shared/actor.js';
import { OrganizationReviewService } from './organization-review.service.js';
import { OrganizationsService } from './organizations.service.js';
import { QuotaPolicyService } from './quota-policy.service.js';

/** Vendor organizations, their review and the quota policy (L-42, L-51). */
@Controller('console')
@RequireConsoleModule('organizations')
export class OrganizationsController {
  constructor(
    private readonly organizations: OrganizationsService,
    private readonly review: OrganizationReviewService,
    private readonly quota: QuotaPolicyService,
  ) {}

  @Get('organizations')
  @SerializeOptions({ schema: consoleOrganizationListResponseSchema })
  list(
    @Query({ schema: consoleOrganizationListQuerySchema }) query: ConsoleOrganizationListQuery,
  ): Promise<ConsoleOrganizationListResponse> {
    return this.organizations.list(query);
  }

  @Post('organizations/review')
  @HttpCode(HttpStatus.OK)
  @RateLimit('console-actions')
  @SerializeOptions({ schema: bulkOrganizationReviewResponseSchema })
  reviewMany(
    @Body({ schema: bulkOrganizationReviewBodySchema }) body: BulkOrganizationReviewBody,
    @Actor() actor: ConsoleActor,
  ): Promise<BulkOrganizationReviewResponse> {
    return this.review.reviewMany(body, actor);
  }

  @Get('organizations/:id')
  @SerializeOptions({ schema: consoleOrganizationDetailSchema })
  detail(@Param('id', { schema: idSchema }) id: string): Promise<ConsoleOrganizationDetail> {
    return this.organizations.detail(id);
  }

  @Patch('organizations/:id')
  @RateLimit('console-actions')
  @SerializeOptions({ schema: consoleOrganizationDetailSchema })
  update(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateConsoleOrganizationBodySchema }) body: UpdateConsoleOrganizationBody,
    @Actor() actor: ConsoleActor,
  ): Promise<ConsoleOrganizationDetail> {
    return this.review.update(id, body, actor);
  }

  @Get('organizations/:id/questions')
  @SerializeOptions({ schema: organizationQuestionsResponseSchema })
  questions(
    @Param('id', { schema: idSchema }) id: string,
    @Query({ schema: organizationQuestionsQuerySchema }) query: OrganizationQuestionsQuery,
  ): Promise<OrganizationQuestionsResponse> {
    return this.organizations.questions(id, query);
  }

  @Get('organizations/:id/profile')
  @SerializeOptions({ schema: consoleVendorProfileSchema })
  vendorProfile(@Param('id', { schema: idSchema }) id: string): Promise<ConsoleVendorProfile> {
    return this.organizations.vendorProfile(id);
  }

  @Get('quota-policy')
  @SerializeOptions({ schema: quotaPolicySchema })
  quotaPolicy(): Promise<QuotaPolicy> {
    return this.quota.get();
  }

  @Put('quota-policy')
  @RateLimit('console-actions')
  @SerializeOptions({ schema: quotaPolicySchema })
  replaceQuotaPolicy(
    @Body({ schema: quotaPolicyBodySchema }) body: QuotaPolicyBody,
    @Actor() actor: ConsoleActor,
  ): Promise<QuotaPolicy> {
    return this.quota.replace(body, actor);
  }
}
