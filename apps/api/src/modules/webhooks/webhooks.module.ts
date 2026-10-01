import { Module } from '@nestjs/common';
import type { Redis } from '@pintell/server-kit';
import { PinoLogger } from 'nestjs-pino';

import type { ApiConfig } from '../../config/api-config.js';
import { API_CONFIG } from '../../config/config.module.js';
import { redisKeyValueStore } from '../../infrastructure/redis/key-value-store.js';
import { REDIS_CACHE } from '../../infrastructure/redis/redis.tokens.js';
import { AccountsModule } from '../accounts/accounts.module.js';
import { ClerkWebhookController } from './clerk-webhook.controller.js';
import {
  CLERK_WEBHOOK_VERIFIER,
  ClerkWebhookService,
  WEBHOOK_IDEMPOTENCY,
} from './clerk-webhook.service.js';
import { ClerkWebhookVerifier } from './clerk-webhook.verifier.js';
import { WebhookIdempotency } from './webhook-idempotency.js';

@Module({
  imports: [AccountsModule],
  controllers: [ClerkWebhookController],
  providers: [
    {
      provide: CLERK_WEBHOOK_VERIFIER,
      inject: [API_CONFIG],
      useFactory: (config: ApiConfig) =>
        new ClerkWebhookVerifier(config.clerk.webhookSigningSecret),
    },
    {
      provide: WEBHOOK_IDEMPOTENCY,
      inject: [REDIS_CACHE, PinoLogger],
      useFactory: (redis: Redis, logger: PinoLogger) => {
        logger.setContext(WebhookIdempotency.name);
        return new WebhookIdempotency(redisKeyValueStore(redis), logger);
      },
    },
    ClerkWebhookService,
  ],
})
export class WebhooksModule {}
