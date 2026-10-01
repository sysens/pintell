import { Global, Inject, Injectable, Module, type OnApplicationShutdown } from '@nestjs/common';
import { createDatabase, type DatabaseHandle } from '@pintell/db';

import type { ApiConfig } from '../../config/api-config.js';
import { API_CONFIG } from '../../config/config.module.js';

/** Token of the `DatabaseHandle` (`{ db, sql, close }`). */
export const DATABASE = Symbol('DATABASE');

/** `constructor(@InjectDatabase() private readonly database: DatabaseHandle)`; query through `.db`. */
export const InjectDatabase = (): PropertyDecorator & ParameterDecorator => Inject(DATABASE);

/**
 * Closes the pool after the HTTP server has stopped (Nest calls
 * `onApplicationShutdown` after closing the listener), so requests still in flight
 * during a graceful shutdown finish their queries.
 */
@Injectable()
class DatabaseLifecycle implements OnApplicationShutdown {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async onApplicationShutdown(): Promise<void> {
    await this.database.close();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: DATABASE,
      inject: [API_CONFIG],
      useFactory: (config: ApiConfig): DatabaseHandle =>
        createDatabase({
          url: config.database.url,
          maxConnections: config.database.poolMax,
          applicationName: `pintell-${config.service}`,
        }),
    },
    DatabaseLifecycle,
  ],
  exports: [DATABASE],
})
export class DatabaseModule {}
