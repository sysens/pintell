import { Body, Controller, Param, Post, Req, Res } from '@nestjs/common';
import {
  noticeIdSchema,
  type TorLetterBody,
  torLetterBodySchema,
  type TorLetterStreamEvent,
  torLetterStreamEventSchema,
} from '@pintell/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { InjectPinoLogger } from 'nestjs-pino';

import { CurrentPrincipal } from '../../common/auth/auth.decorators.js';
import type { Principal } from '../../common/auth/principal.js';
import { RequireOrganization } from '../../common/authz/access.decorators.js';
import { streamErrorData, streamSse } from '../../common/http/sse.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import { RateLimit } from '../../common/rate-limit/rate-limit.policies.js';
import { LifecycleService } from '../../infrastructure/lifecycle/lifecycle.module.js';
import { organizationOf } from '../member/active-organization.js';
import { TorLetterService } from './tor-letter.service.js';

@Controller('tenders')
@RequireOrganization()
export class TorLetterController {
  constructor(
    private readonly letters: TorLetterService,
    private readonly lifecycle: LifecycleService,
    @InjectPinoLogger(TorLetterController.name) private readonly logger: LogSink,
  ) {}

  /** Streams `draft` deltas, then one `letter` (or `error`); paid, so rate limited and metered. */
  @Post(':id/tor-request-letter')
  @RateLimit('chat')
  async letter(
    @Param('id', { schema: noticeIdSchema }) noticeId: string,
    @Body({ schema: torLetterBodySchema }) body: TorLetterBody,
    @CurrentPrincipal() principal: Principal,
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const letter = await this.letters.prepare(principal, organizationOf(principal), noticeId, body);
    try {
      await streamSse(
        request,
        reply,
        {
          schema: torLetterStreamEventSchema,
          shutdownSignal: this.lifecycle.shutdownSignal,
          logger: this.logger,
          onError: (error): TorLetterStreamEvent => ({
            event: 'error',
            data: streamErrorData(error),
          }),
        },
        (signal) => this.letters.stream(letter, signal),
      );
    } finally {
      await letter.hold.release();
    }
  }
}
