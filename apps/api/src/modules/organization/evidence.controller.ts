import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  SerializeOptions,
} from '@nestjs/common';
import {
  type CreateEvidenceBody,
  createEvidenceBodySchema,
  type EvidenceDocument,
  evidenceDocumentSchema,
  type EvidenceFile,
  evidenceFileSchema,
  type EvidenceList,
  evidenceListSchema,
  type EvidenceUploadTicket,
  evidenceUploadTicketSchema,
} from '@pintell/contracts';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import {
  RequireOrganization,
  RequireOrganizationAdmin,
} from '../../common/authz/access.decorators.js';
import { RateLimit } from '../../common/rate-limit/rate-limit.policies.js';
import { clientInfo } from '../../infrastructure/audit/audit.service.js';
import { organizationOf } from '../member/active-organization.js';
import { EvidenceService } from './evidence.service.js';

const evidenceIdSchema = z.uuid();

/** The organization's evidence documents: members read them, admins add and remove them. */
@Controller('organization/evidence')
export class EvidenceController {
  constructor(private readonly evidence: EvidenceService) {}

  @Get()
  @RequireOrganization({ allowUnconfirmed: true })
  @SerializeOptions({ schema: evidenceListSchema })
  list(@CurrentPrincipal() principal: Principal): Promise<EvidenceList> {
    return this.evidence.list(organizationOf(principal));
  }

  @Post()
  @RequireOrganizationAdmin()
  @RateLimit('uploads')
  @SerializeOptions({ schema: evidenceUploadTicketSchema })
  create(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: createEvidenceBodySchema }) body: CreateEvidenceBody,
    @Req() request: FastifyRequest,
  ): Promise<EvidenceUploadTicket> {
    return this.evidence.create(principal, organizationOf(principal), body, clientInfo(request));
  }

  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  @RequireOrganizationAdmin()
  @RateLimit('uploads')
  @SerializeOptions({ schema: evidenceDocumentSchema })
  complete(
    @CurrentPrincipal() principal: Principal,
    @Param('id', { schema: evidenceIdSchema }) id: string,
  ): Promise<EvidenceDocument> {
    return this.evidence.complete(organizationOf(principal), id);
  }

  @Get(':id/file')
  @RequireOrganization({ allowUnconfirmed: true })
  @SerializeOptions({ schema: evidenceFileSchema })
  file(
    @CurrentPrincipal() principal: Principal,
    @Param('id', { schema: evidenceIdSchema }) id: string,
  ): Promise<EvidenceFile> {
    return this.evidence.file(organizationOf(principal), id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireOrganizationAdmin()
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('id', { schema: evidenceIdSchema }) id: string,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    return this.evidence.remove(principal, organizationOf(principal), id, clientInfo(request));
  }
}
