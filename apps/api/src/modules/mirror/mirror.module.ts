import { Module } from '@nestjs/common';
import { createIfiClientFromConnection, type IfiClient, type Redis } from '@pintell/server-kit';
import { PinoLogger } from 'nestjs-pino';

import type { ApiConfig } from '../../config/api-config.js';
import { API_CONFIG } from '../../config/config.module.js';
import { redisKeyValueStore } from '../../infrastructure/redis/key-value-store.js';
import { REDIS_CACHE } from '../../infrastructure/redis/redis.tokens.js';
import { IFI_CLIENT, IFI_EVENTS, IfiWebhookService } from './ifi-webhook.service.js';
import { IfiWebhookController, MirrorStatusController } from './mirror.controllers.js';
import { MirrorStatusRepository } from './mirror-status.repository.js';
import { MirrorStatusService } from './mirror-status.service.js';

/**
 * The API's side of the IFI Aggregator mirror (docs/MIRROR.md): the webhook
 * receiver and the console status. The aggregator client is built only when
 * MIRROR_MODE is not `off`; keys that do not load stop the boot.
 */
@Module({
  controllers: [IfiWebhookController, MirrorStatusController],
  providers: [
    {
      provide: IFI_CLIENT,
      inject: [API_CONFIG, PinoLogger],
      useFactory: async (config: ApiConfig, logger: PinoLogger): Promise<IfiClient | null> => {
        const { connection } = config.mirror;
        return connection === null
          ? null
          : createIfiClientFromConnection(connection, logger.logger);
      },
    },
    {
      provide: IFI_EVENTS,
      inject: [REDIS_CACHE],
      useFactory: (redis: Redis) => redisKeyValueStore(redis),
    },
    MirrorStatusRepository,
    MirrorStatusService,
    IfiWebhookService,
  ],
})
export class MirrorModule {}
