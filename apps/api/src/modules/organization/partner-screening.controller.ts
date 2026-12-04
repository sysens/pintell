import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  SerializeOptions,
} from '@nestjs/common';
import {
  type NameScreening,
  type NameScreeningInput,
  nameScreeningInputSchema,
  nameScreeningSchema,
} from '@pintell/contracts';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import { RequireOrganization } from '../../common/authz/access.decorators.js';
import { RateLimit } from '../../common/rate-limit/rate-limit.policies.js';
import { NameScreeningService } from '../radar/name-screening.service.js';
import { organizationOf } from '../member/active-organization.js';
import { PartnersRepository } from './partners.repository.js';

/**
 * `/v1/organization/partners/screening` (docs/RADAR.md): the organization's
 * saved JV partners (`GET`) or names a member types (`POST`: partners,
 * subcontractors, competitors) against both debarment lists, as the radar
 * screens a tender's bidders. Members of a confirmed organization, like the
 * radar; each call reads the whole lists, so it has its own rate limit.
 */
@Controller('organization/partners/screening')
@RequireOrganization()
@RateLimit('screening')
export class PartnerScreeningController {
  constructor(
    @Inject(PartnersRepository) private readonly partners: Pick<PartnersRepository, 'list'>,
    @Inject(NameScreeningService) private readonly screening: Pick<NameScreeningService, 'screen'>,
  ) {}

  @Get()
  @SerializeOptions({ schema: nameScreeningSchema })
  async saved(@CurrentPrincipal() principal: Principal): Promise<NameScreening> {
    const rows = await this.partners.list(organizationOf(principal));
    return this.screening.screen(rows.map(({ name, country }) => ({ name, country })));
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @SerializeOptions({ schema: nameScreeningSchema })
  typed(
    @Body({ schema: nameScreeningInputSchema }) body: NameScreeningInput,
  ): Promise<NameScreening> {
    // A name typed twice is screened once.
    return this.screening.screen([...new Set(body.names)].map((name) => ({ name, country: null })));
  }
}
