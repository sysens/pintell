import { Global, Injectable, Module, type OnApplicationShutdown } from '@nestjs/common';
import { closeRedis, createRedis, type Redis } from '@pintell/server-kit';
import { PinoLogger } from 'nestjs-pino';

import type { ApiConfig } from '../../config/api-config.js';
import { API_CONFIG } from '../../config/config.module.js';
import { RedisLockService } from './redis-lock.service.js';
import { InjectCacheRedis, InjectQueueRedis, REDIS_CACHE, REDIS_QUEUE } from './redis.tokens.js';

@Injectable()
class RedisLifecycle implements OnApplicationShutdown {
  constructor(
    @InjectCacheRedis() private readonly cache: Redis,
    @InjectQueueRedis() private readonly queue: Redis,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext('Redis');
  }

  async onApplicationShutdown(): Promise<void> {
    const outcomes = await Promise.all([closeRedis(this.cache), closeRedis(this.queue)]);
    for (const outcome of outcomes) {
      if (outcome.status === 'disconnected' && outcome.cause !== undefined) {
        this.logger.warn({ err: outcome.cause }, 'redis did not quit cleanly');
      }
    }
  }
}

function connect(config: ApiConfig, logger: PinoLogger, purpose: 'cache' | 'queue-producer') {
  logger.setContext('Redis');
  return createRedis(config.redisUrl, { purpose, service: config.service, logger });
}

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CACHE,
      inject: [API_CONFIG, PinoLogger],
      useFactory: (config: ApiConfig, logger: PinoLogger): Redis =>
        connect(config, logger, 'cache'),
    },
    {
      provide: REDIS_QUEUE,
      inject: [API_CONFIG, PinoLogger],
      useFactory: (config: ApiConfig, logger: PinoLogger): Redis =>
        connect(config, logger, 'queue-producer'),
    },
    RedisLifecycle,
    RedisLockService,
  ],
  exports: [REDIS_CACHE, REDIS_QUEUE, RedisLockService],
})
export class RedisModule {}
