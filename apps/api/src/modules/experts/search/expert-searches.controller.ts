import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  SerializeOptions,
} from '@nestjs/common';
import {
  type CreateExpertSearchBody,
  createExpertSearchBodySchema,
  type EvidenceRequestResponse,
  evidenceRequestResponseSchema,
  type ExpertSearch,
  type ExpertSearchDetail,
  expertSearchDetailSchema,
  type ExpertSearchList,
  expertSearchListSchema,
  expertSearchSchema,
  type ExpertSearchTicket,
  expertSearchTicketSchema,
  idSchema,
  type Locale,
  searchPositionIdSchema,
} from '@pintell/contracts';
import type { FastifyRequest } from 'fastify';

import { CurrentPrincipal } from '../../../common/auth/auth.decorators.js';
import type { Principal } from '../../../common/auth/principal.js';
import { RequireOrganization } from '../../../common/authz/access.decorators.js';
import { RequestLocale } from '../../../common/http/locale.js';
import { RateLimit } from '../../../common/rate-limit/rate-limit.policies.js';
import { clientInfo } from '../../../infrastructure/audit/audit.service.js';
import type { UploadActor } from '../../documents/uploads.service.js';
import { ExpertEvidenceService } from './expert-evidence.service.js';
import { ExpertSearchesService } from './expert-searches.service.js';

function actorOf(principal: Principal, request: FastifyRequest): UploadActor {
  return { principal, requestId: request.id, client: clientInfo(request) };
}

/**
 * An organization's expert searches: upload a tender document, read the
 * positions it asks for, see the directory experts who fit each (members).
 */
@Controller('organization/expert-searches')
@RequireOrganization()
export class ExpertSearchesController {
  constructor(
    private readonly searches: ExpertSearchesService,
    private readonly evidence: ExpertEvidenceService,
  ) {}

  @Post()
  @RateLimit('uploads')
  @SerializeOptions({ schema: expertSearchTicketSchema })
  create(
    @Body({ schema: createExpertSearchBodySchema }) body: CreateExpertSearchBody,
    @CurrentPrincipal() principal: Principal,
    @Req() request: FastifyRequest,
  ): Promise<ExpertSearchTicket> {
    return this.searches.create(actorOf(principal, request), body);
  }

  @Get()
  @SerializeOptions({ schema: expertSearchListSchema })
  list(@CurrentPrincipal() principal: Principal): Promise<ExpertSearchList> {
    return this.searches.list(principal);
  }

  @Get(':id')
  @SerializeOptions({ schema: expertSearchDetailSchema })
  detail(
    @Param('id', { schema: idSchema }) id: string,
    @CurrentPrincipal() principal: Principal,
    @RequestLocale() locale: Locale,
  ): Promise<ExpertSearchDetail> {
    return this.searches.detail(principal, id, locale);
  }

  @Post(':id/complete')
  @HttpCode(200)
  @RateLimit('uploads')
  @SerializeOptions({ schema: expertSearchSchema })
  complete(
    @Param('id', { schema: idSchema }) id: string,
    @CurrentPrincipal() principal: Principal,
    @Req() request: FastifyRequest,
  ): Promise<ExpertSearch> {
    return this.searches.complete(actorOf(principal, request), id);
  }

  /** Asks for the candidates shown under one position to be checked against its requirements. */
  @Post(':id/positions/:positionId/evidence')
  @HttpCode(200)
  @RateLimit('chat')
  @SerializeOptions({ schema: evidenceRequestResponseSchema })
  checkEvidence(
    @Param('id', { schema: idSchema }) id: string,
    @Param('positionId', { schema: searchPositionIdSchema }) positionId: string,
    @CurrentPrincipal() principal: Principal,
    @RequestLocale() locale: Locale,
  ): Promise<EvidenceRequestResponse> {
    return this.evidence.request(principal, id, positionId, locale);
  }
}
