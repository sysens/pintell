import { Global, Inject, Injectable, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ensureError } from '@pintell/contracts';
import { type Redis, withTimeout } from '@pintell/server-kit';
import { PinoLogger } from 'nestjs-pino';

import { REDIS_QUEUE } from '../redis/redis.tokens.js';
import { JobsService } from './jobs.service.js';
import { createQueueRegistry, QUEUES, type QueueRegistry } from './queue-registry.js';

const CLOSE_TIMEOUT_MS = 5000;

@Injectable()
class QueueLifecycle implements OnApplicationShutdown {
  constructor(
    @Inject(QUEUES) private readonly queues: QueueRegistry,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext('Queues');
  }

  async onApplicationShutdown(): Promise<void> {
    const results = await Promise.allSettled(
      Object.values(this.queues).map((queue) =>
        withTimeout(queue.close(), CLOSE_TIMEOUT_MS, `close queue ${queue.name}`),
      ),
    );
    for (const result of results) {
      if (result.status === 'rejected') {
        this.logger.warn({ err: ensureError(result.reason) }, 'queue did not close cleanly');
      }
    }
  }
}

@Global()
@Module({
  providers: [
    {
      provide: QUEUES,
      inject: [REDIS_QUEUE, PinoLogger],
      useFactory: (connection: Redis, logger: PinoLogger): QueueRegistry => {
        logger.setContext('Queues');
        // Debug only: the shared connection already logs each Redis error once.
        return createQueueRegistry(connection, (queue, error) => {
          logger.debug({ err: error, queue }, 'queue connection error');
        });
      },
    },
    QueueLifecycle,
    JobsService,
  ],
  exports: [QUEUES, JobsService],
})
export class QueueModule {}
