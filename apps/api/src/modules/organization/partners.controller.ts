import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Req,
  SerializeOptions,
} from '@nestjs/common';
import {
  type Partner,
  type PartnerInput,
  partnerInputSchema,
  type PartnerList,
  partnerListSchema,
  partnerSchema,
} from '@pintell/contracts';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import {
  RequireOrganization,
  RequireOrganizationAdmin,
} from '../../common/authz/access.decorators.js';
import { clientInfo } from '../../infrastructure/audit/audit.service.js';
import { organizationOf } from '../member/active-organization.js';
import { PartnersService } from './partners.service.js';

const partnerIdSchema = z.uuid();

/** The organization's JV partners: members read them, admins edit them. */
@Controller('organization/partners')
export class PartnersController {
  constructor(private readonly partners: PartnersService) {}

  @Get()
  @RequireOrganization({ allowUnconfirmed: true })
  @SerializeOptions({ schema: partnerListSchema })
  list(@CurrentPrincipal() principal: Principal): Promise<PartnerList> {
    return this.partners.list(organizationOf(principal));
  }

  @Post()
  @RequireOrganizationAdmin()
  @SerializeOptions({ schema: partnerSchema })
  create(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: partnerInputSchema }) body: PartnerInput,
    @Req() request: FastifyRequest,
  ): Promise<Partner> {
    return this.partners.create(principal, organizationOf(principal), body, clientInfo(request));
  }

  @Put(':id')
  @RequireOrganizationAdmin()
  @SerializeOptions({ schema: partnerSchema })
  update(
    @CurrentPrincipal() principal: Principal,
    @Param('id', { schema: partnerIdSchema }) id: string,
    @Body({ schema: partnerInputSchema }) body: PartnerInput,
    @Req() request: FastifyRequest,
  ): Promise<Partner> {
    return this.partners.update(
      principal,
      organizationOf(principal),
      id,
      body,
      clientInfo(request),
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireOrganizationAdmin()
  remove(
    @CurrentPrincipal() principal: Principal,
    @Param('id', { schema: partnerIdSchema }) id: string,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    return this.partners.remove(principal, organizationOf(principal), id, clientInfo(request));
  }
}
