import { Controller, Get, Query, SerializeOptions } from '@nestjs/common';
import {
  type RecommendationsQuery,
  recommendationsQuerySchema,
  type RecommendationsResponse,
  recommendationsResponseSchema,
} from '@pintell/contracts';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import { RequireOrganization } from '../../common/authz/access.decorators.js';
import { organizationOf } from '../member/active-organization.js';
import { RecommendationsService } from './recommendations.service.js';

@Controller('recommendations')
@RequireOrganization()
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationsService) {}

  /** Private to the organization: `private, no-store` (the default policy). */
  @Get()
  @SerializeOptions({ schema: recommendationsResponseSchema })
  list(
    @Query({ schema: recommendationsQuerySchema }) query: RecommendationsQuery,
    @CurrentPrincipal() principal: Principal,
  ): Promise<RecommendationsResponse> {
    return this.recommendations.list(organizationOf(principal), query);
  }
}
