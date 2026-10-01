import { Body, Controller, Get, Put, Req, SerializeOptions } from '@nestjs/common';
import {
  type OrganizationUsage,
  organizationUsageSchema,
  type VendorProfile,
  type VendorProfileInput,
  vendorProfileInputSchema,
  vendorProfileSchema,
} from '@pintell/contracts';
import type { FastifyRequest } from 'fastify';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import {
  RequireOrganization,
  RequireOrganizationAdmin,
} from '../../common/authz/access.decorators.js';
import { AppError } from '../../common/errors/app-error.js';
import { clientInfo } from '../../infrastructure/audit/audit.service.js';
import { OrganizationProfileService } from './organization-profile.service.js';
import { OrganizationUsageService } from './organization-usage.service.js';

/** The guards have already required an active organization; this narrows the type. */
function organizationOf(principal: Principal): string {
  if (principal.organizationId === null) {
    throw new AppError('organization_required', 403);
  }
  return principal.organizationId;
}

/**
 * The caller's own organization, always the session's active one: no organization
 * id is ever taken from the client (legacy Q8 exposed every vendor's finances
 * through sequential profile ids).
 */
@Controller('organization')
export class OrganizationController {
  constructor(
    private readonly profiles: OrganizationProfileService,
    private readonly usageService: OrganizationUsageService,
  ) {}

  /** Members may read the profile while the organization awaits review. */
  @Get('profile')
  @RequireOrganization({ allowUnconfirmed: true })
  @SerializeOptions({ schema: vendorProfileSchema })
  profile(@CurrentPrincipal() principal: Principal): Promise<VendorProfile> {
    return this.profiles.get(organizationOf(principal));
  }

  /** Admins only; allowed while pending, so the profile is ready at confirmation. */
  @Put('profile')
  @RequireOrganizationAdmin()
  @SerializeOptions({ schema: vendorProfileSchema })
  updateProfile(
    @CurrentPrincipal() principal: Principal,
    @Body({ schema: vendorProfileInputSchema }) body: VendorProfileInput,
    @Req() request: FastifyRequest,
  ): Promise<VendorProfile> {
    return this.profiles.replace(principal, organizationOf(principal), body, clientInfo(request));
  }

  @Get('usage')
  @RequireOrganization()
  @SerializeOptions({ schema: organizationUsageSchema })
  usage(@CurrentPrincipal() principal: Principal): Promise<OrganizationUsage> {
    return this.usageService.usage(organizationOf(principal));
  }
}
