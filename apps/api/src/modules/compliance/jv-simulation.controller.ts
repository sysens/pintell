import { Body, Controller, Param, Post, SerializeOptions } from '@nestjs/common';
import {
  type JvSimulation,
  type JvSimulationBody,
  jvSimulationBodySchema,
  jvSimulationSchema,
  type Locale,
  noticeIdSchema,
} from '@pintell/contracts';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import { RequireOrganization } from '../../common/authz/access.decorators.js';
import { RequestLocale } from '../../common/http/locale.js';
import { organizationOf } from '../member/active-organization.js';
import { JvSimulationService } from './jv-simulation.service.js';

/** The JV reading of a tender with one of the organization's own partners. */
@Controller('tenders')
@RequireOrganization()
export class JvSimulationController {
  constructor(private readonly simulations: JvSimulationService) {}

  /** POST, not GET: the response carries declared finances and must never be cached or logged. */
  @Post(':id/jv-simulation')
  @SerializeOptions({ schema: jvSimulationSchema })
  simulate(
    @Param('id', { schema: noticeIdSchema }) noticeId: string,
    @Body({ schema: jvSimulationBodySchema }) body: JvSimulationBody,
    @CurrentPrincipal() principal: Principal,
    @RequestLocale() locale: Locale,
  ): Promise<JvSimulation> {
    return this.simulations.simulate(organizationOf(principal), noticeId, body.partnerId, locale);
  }
}
