import { Global, Inject, Injectable, Module, type OnApplicationShutdown } from '@nestjs/common';
import { createDatabase, type DatabaseHandle } from '@pintell/db';

import type { ApiConfig } from '../../config/api-config.js';
import { API_CONFIG } from '../../config/config.module.js';

/** Token of the `DatabaseHandle` (`{ db, sql, close }`). */
export const DATABASE = Symbol('DATABASE');

/** `constructor(@InjectDatabase() private readonly database: DatabaseHandle)`; query through `.db`. */
export const InjectDatabase = (): PropertyDecorator & ParameterDecorator => Inject(DATABASE);

/**
 * The connection URL with the API's session timeouts. postgres.js sends query
 * parameters it does not recognise as startup parameters, so Postgres applies them
 * to every pooled connection before its first query. A pooler in between must let
 * them through (PgBouncer: `ignore_startup_parameters`), or set the timeout to 0.
 */
export function withSessionTimeouts(
  url: string,
  database: Pick<ApiConfig['database'], 'statementTimeoutMs' | 'idleInTransactionTimeoutMs'>,
): string {
  const settings = new URLSearchParams();
  if (database.statementTimeoutMs > 0) {
    settings.set('statement_timeout', String(database.statementTimeoutMs));
  }
  if (database.idleInTransactionTimeoutMs > 0) {
    settings.set(
      'idle_in_transaction_session_timeout',
      String(database.idleInTransactionTimeoutMs),
    );
  }
  if (settings.size === 0) {
    return url;
  }
  // Appended rather than rebuilt with `URL`: a multi-host URL is not one `URL` can
  // parse, and on a repeated key postgres.js keeps the last value, i.e. ours.
  return `${url}${url.includes('?') ? '&' : '?'}${settings.toString()}`;
}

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
          url: withSessionTimeouts(config.database.url, config.database),
          maxConnections: config.database.poolMax,
          applicationName: `pintell-${config.service}`,
        }),
    },
    DatabaseLifecycle,
  ],
  exports: [DATABASE],
})
export class DatabaseModule {}
