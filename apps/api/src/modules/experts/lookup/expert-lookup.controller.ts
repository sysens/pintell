import { Controller, Get, HttpCode, Param, Post, SerializeOptions } from '@nestjs/common';
import {
  type ExpertLookupRequestResponse,
  expertLookupRequestResponseSchema,
  type ExpertLookupResponse,
  expertLookupResponseSchema,
  idSchema,
  type Locale,
} from '@pintell/contracts';

import { CurrentPrincipal } from '../../../common/auth/auth.decorators.js';
import type { Principal } from '../../../common/auth/principal.js';
import { RequireOrganization } from '../../../common/authz/access.decorators.js';
import { RequestLocale } from '../../../common/http/locale.js';
import { RateLimit } from '../../../common/rate-limit/rate-limit.policies.js';
import { ExpertLookupService } from './expert-lookup.service.js';

/**
 * The lookup of a directory expert's present work and contacts (members): the
 * position held now, the project of that work and when it ends, a work and a
 * personal email. Paid by the deployment at a data provider's rates, so asked
 * for one expert at a time, by a button on the expert's page.
 */
@Controller('experts')
@RequireOrganization()
export class ExpertLookupController {
  constructor(private readonly lookups: ExpertLookupService) {}

  @Get(':id/lookup')
  @SerializeOptions({ schema: expertLookupResponseSchema })
  get(
    @Param('id', { schema: idSchema }) expertId: string,
    @CurrentPrincipal() principal: Principal,
  ): Promise<ExpertLookupResponse> {
    return this.lookups.get(principal, expertId);
  }

  @Post(':id/lookup')
  @HttpCode(200)
  @RateLimit('chat')
  @SerializeOptions({ schema: expertLookupRequestResponseSchema })
  request(
    @Param('id', { schema: idSchema }) expertId: string,
    @CurrentPrincipal() principal: Principal,
    @RequestLocale() locale: Locale,
  ): Promise<ExpertLookupRequestResponse> {
    return this.lookups.request(principal, expertId, locale);
  }
}
