import { Controller, Get, Param, SerializeOptions } from '@nestjs/common';
import {
  type CompanyRadar,
  companyRadarSchema,
  noticeIdSchema,
  type ProjectRadarResponse,
  projectIdSchema,
  projectRadarResponseSchema,
  slugSchema,
  type TenderRadarResponse,
  tenderRadarResponseSchema,
} from '@pintell/contracts';

import { RequireOrganization } from '../../common/authz/access.decorators.js';
import { CompanyRadarService } from './company-radar.service.js';
import { RadarService } from './radar.service.js';

/** `GET /v1/tenders/:id/radar` — the tender risk radar, members only (docs/RADAR.md). */
@Controller('tenders')
@RequireOrganization()
export class RadarController {
  constructor(private readonly radar: RadarService) {}

  @Get(':id/radar')
  @SerializeOptions({ schema: tenderRadarResponseSchema })
  forNotice(@Param('id', { schema: noticeIdSchema }) id: string): Promise<TenderRadarResponse> {
    return this.radar.forNotice(id);
  }
}

/** `GET /v1/projects/:id/radar` — the buyer's record and the project's health, members only. */
@Controller('projects')
@RequireOrganization()
export class ProjectRadarController {
  constructor(private readonly radar: RadarService) {}

  @Get(':id/radar')
  @SerializeOptions({ schema: projectRadarResponseSchema })
  forProject(@Param('id', { schema: projectIdSchema }) id: string): Promise<ProjectRadarResponse> {
    return this.radar.forProject(id);
  }
}

/** `GET /v1/companies/:slug/radar` — the firm against the debarment list and its flagged awards. */
@Controller('companies')
@RequireOrganization()
export class CompanyRadarController {
  constructor(private readonly radar: CompanyRadarService) {}

  @Get(':slug/radar')
  @SerializeOptions({ schema: companyRadarSchema })
  forCompany(@Param('slug', { schema: slugSchema }) slug: string): Promise<CompanyRadar> {
    return this.radar.forCompany(slug);
  }
}
