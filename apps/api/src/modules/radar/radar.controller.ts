import { Controller, Get, Param, SerializeOptions } from '@nestjs/common';
import {
  noticeIdSchema,
  type TenderRadarResponse,
  tenderRadarResponseSchema,
} from '@pintell/contracts';

import { RequireOrganization } from '../../common/authz/access.decorators.js';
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
