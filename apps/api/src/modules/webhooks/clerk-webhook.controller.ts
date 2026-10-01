import { Controller, HttpCode, Post, Req } from '@nestjs/common';
import { RouteConfig } from '@nestjs/platform-fastify';
import type { FastifyRequest } from 'fastify';

import { Public } from '../../common/auth/auth.decorators.js';
import { SkipRateLimit } from '../../common/rate-limit/rate-limit.policies.js';
import { ClerkWebhookService } from './clerk-webhook.service.js';

/**
 * `POST /v1/webhooks/clerk` — Svix-signed Clerk events (users, organizations,
 * memberships). Authenticated by signature instead of a session, so it is public
 * and not rate limited (Svix delivers in bursts after an outage or a bulk import;
 * a throttled delivery would only be retried later).
 */
@Controller('webhooks')
@Public()
@SkipRateLimit()
export class ClerkWebhookController {
  constructor(private readonly webhooks: ClerkWebhookService) {}

  @Post('clerk')
  @HttpCode(204)
  @RouteConfig({ rawBody: true })
  async clerk(@Req() request: FastifyRequest): Promise<void> {
    await this.webhooks.handle(request.rawBody, request.headers);
  }
}
