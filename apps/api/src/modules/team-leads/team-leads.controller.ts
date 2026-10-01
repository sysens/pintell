import { Controller, Get, Param, Query, SerializeOptions } from '@nestjs/common';
import {
  slugSchema,
  type TeamLeadDetail,
  teamLeadDetailSchema,
  type TeamLeadListQuery,
  teamLeadListQuerySchema,
  type TeamLeadListResponse,
  teamLeadListResponseSchema,
} from '@pintell/contracts';

import { RequireOrganization } from '../../common/authz/access.decorators.js';
import { TeamLeadsService } from './team-leads.service.js';

/**
 * `GET /v1/team-leads` and `GET /v1/team-leads/:slug` — members only: both
 * carry work addresses, and every other contact the product holds is
 * member-only too.
 */
@Controller('team-leads')
@RequireOrganization()
export class TeamLeadsController {
  constructor(private readonly leads: TeamLeadsService) {}

  @Get()
  @SerializeOptions({ schema: teamLeadListResponseSchema })
  list(
    @Query({ schema: teamLeadListQuerySchema }) query: TeamLeadListQuery,
  ): Promise<TeamLeadListResponse> {
    return this.leads.list(query);
  }

  @Get(':slug')
  @SerializeOptions({ schema: teamLeadDetailSchema })
  detail(@Param('slug', { schema: slugSchema }) slug: string): Promise<TeamLeadDetail> {
    return this.leads.detail(slug);
  }
}
