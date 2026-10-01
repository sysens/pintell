import { Controller, Get, SerializeOptions } from '@nestjs/common';
import { type Me, meSchema } from '@pintell/contracts';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import { MeService } from './me.service.js';

@Controller('me')
export class MeController {
  constructor(private readonly service: MeService) {}

  /** Any signed-in user, with or without an organization (the waiting room needs it). */
  @Get()
  @SerializeOptions({ schema: meSchema })
  me(@CurrentPrincipal() principal: Principal): Promise<Me> {
    return this.service.me(principal);
  }
}
