import { Body, Controller, Get, Param, Post, Put, Req, SerializeOptions } from '@nestjs/common';
import {
  type AnalysisRequestResponse,
  analysisRequestResponseSchema,
  type AssessBody,
  assessBodySchema,
  type Assessment,
  assessmentSchema,
  type DeclarationsBody,
  declarationsBodySchema,
  type Locale,
  type MatchScore,
  matchScoreSchema,
  noticeIdSchema,
  type TenderAnalysis,
  tenderAnalysisSchema,
  type TenderRequirements,
  tenderRequirementsSchema,
  type TenderScopeSummary,
  tenderScopeSummarySchema,
} from '@pintell/contracts';
import type { FastifyRequest } from 'fastify';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import { RequireOrganization } from '../../common/authz/access.decorators.js';
import { RequestLocale } from '../../common/http/locale.js';
import { clientInfo } from '../../infrastructure/audit/audit.service.js';
import { organizationOf } from '../member/active-organization.js';
import { AnalysisService } from './analysis.service.js';
import { AssessmentService } from './assessment.service.js';
import { MatchService } from './match.service.js';
import { RequirementsService } from './requirements.service.js';

/**
 * The compliance side of a tender page, for confirmed members. Every read is
 * scoped to the session's organization: its own private-upload rows, its own
 * profile and declarations, never another vendor's.
 */
@Controller('tenders')
@RequireOrganization()
export class ComplianceController {
  constructor(
    private readonly requirementsService: RequirementsService,
    private readonly assessments: AssessmentService,
    private readonly matches: MatchService,
    private readonly analyses: AnalysisService,
  ) {}

  /** Where the tender's shared analysis stands, and how much of today's allowance is left. */
  @Get(':id/analysis')
  @SerializeOptions({ schema: tenderAnalysisSchema })
  analysis(
    @Param('id', { schema: noticeIdSchema }) noticeId: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<TenderAnalysis> {
    return this.analyses.view(organizationOf(principal), noticeId);
  }

  /** Asks for the tender's analysis: starts the read, or reuses the one that exists. */
  @Post(':id/analysis')
  @SerializeOptions({ schema: analysisRequestResponseSchema })
  requestAnalysis(
    @Param('id', { schema: noticeIdSchema }) noticeId: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<AnalysisRequestResponse> {
    return this.analyses.request(organizationOf(principal), principal.userId, noticeId);
  }

  @Get(':id/requirements')
  @SerializeOptions({ schema: tenderRequirementsSchema })
  requirements(
    @Param('id', { schema: noticeIdSchema }) noticeId: string,
    @CurrentPrincipal() principal: Principal,
    @RequestLocale() locale: Locale,
  ): Promise<TenderRequirements> {
    return this.requirementsService.list(organizationOf(principal), noticeId, locale);
  }

  @Get(':id/summary')
  @SerializeOptions({ schema: tenderScopeSummarySchema })
  summary(
    @Param('id', { schema: noticeIdSchema }) noticeId: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<TenderScopeSummary> {
    return this.requirementsService.summary(organizationOf(principal), noticeId);
  }

  /** POST, not GET: the response carries declared finances and must never be cached or logged. */
  @Post(':id/assessment')
  @SerializeOptions({ schema: assessmentSchema })
  assess(
    @Param('id', { schema: noticeIdSchema }) noticeId: string,
    @Body({ schema: assessBodySchema }) body: AssessBody,
    @CurrentPrincipal() principal: Principal,
    @RequestLocale() locale: Locale,
  ): Promise<Assessment> {
    return this.assessments.assess(organizationOf(principal), noticeId, locale, body);
  }

  @Put(':id/declarations')
  @SerializeOptions({ schema: assessmentSchema })
  declare(
    @Param('id', { schema: noticeIdSchema }) noticeId: string,
    @Body({ schema: declarationsBodySchema }) body: DeclarationsBody,
    @CurrentPrincipal() principal: Principal,
    @RequestLocale() locale: Locale,
    @Req() request: FastifyRequest,
  ): Promise<Assessment> {
    return this.assessments.declare(
      principal,
      organizationOf(principal),
      noticeId,
      locale,
      body,
      clientInfo(request),
    );
  }

  @Get(':id/match')
  @SerializeOptions({ schema: matchScoreSchema })
  match(
    @Param('id', { schema: noticeIdSchema }) noticeId: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<MatchScore> {
    return this.matches.match(organizationOf(principal), noticeId);
  }
}
