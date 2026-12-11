import { Controller, Get, HttpCode, Post, Req, SerializeOptions } from '@nestjs/common';
import { RouteConfig } from '@nestjs/platform-fastify';
import { type MirrorStatus, mirrorStatusSchema } from '@pintell/contracts';
import type { FastifyRequest } from 'fastify';

import { Public } from '../../common/auth/auth.decorators.js';
import { RequireConsoleModule } from '../../common/authz/access.decorators.js';
import { IfiWebhookService } from './ifi-webhook.service.js';
import { MirrorStatusService } from './mirror-status.service.js';

/**
 * `POST /v1/webhooks/feed` — the upstream feed's sealed `changes.available`
 * deliveries. Authenticated by the envelope (signed by the upstream,
 * encrypted to Pintell's key), so the route is public; it stays under the
 * anonymous per-address rate limit, and takes `application/jose` bodies of at
 * most 64 KiB only (http/configure-app.ts).
 */
@Controller('webhooks')
@Public()
export class IfiWebhookController {
  constructor(private readonly webhooks: IfiWebhookService) {}

  @Post('feed')
  @HttpCode(204)
  @RouteConfig({ rawBody: true, joseBody: true })
  async ifi(@Req() request: FastifyRequest): Promise<void> {
    await this.webhooks.receive(request.rawBody, request.headers);
  }
}

/** `GET /v1/console/mirror` — the mirror at a glance, beside the sync runs it replaces. */
@Controller('console')
@RequireConsoleModule('ingestion')
export class MirrorStatusController {
  constructor(private readonly status: MirrorStatusService) {}

  @Get('mirror')
  @SerializeOptions({ schema: mirrorStatusSchema })
  mirror(): Promise<MirrorStatus> {
    return this.status.status();
  }
}
