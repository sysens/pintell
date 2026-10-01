import type { IncomingMessage, ServerResponse } from 'node:http';

import { type DynamicModule, Module } from '@nestjs/common';
import { API_PREFIX } from '@pintell/contracts';
import { createLogger } from '@pintell/server-kit';
import { LoggerModule, type Params } from 'nestjs-pino';

import type { ApiConfig } from '../../config/api-config.js';
import { API_CONFIG } from '../../config/config.module.js';

/** Probed every few seconds by the orchestrator; logging them would drown real traffic. */
const UNLOGGED_PATHS = new Set([`${API_PREFIX}/health/live`, `${API_PREFIX}/health/ready`]);

interface SerializedRequest {
  readonly id?: string | number | object;
  readonly method?: string;
  readonly url?: string;
}

interface SerializedResponse {
  readonly statusCode?: number;
}

function pathOf(url: string | undefined): string | undefined {
  return url?.split('?', 1)[0];
}

/**
 * Only id, method and path: query strings carry search text a person typed, and
 * headers carry sessions. The redaction rules of the shared logger stay in force
 * for anything else a call site logs.
 */
function serializeRequest(request: SerializedRequest): object {
  return { id: request.id, method: request.method, path: pathOf(request.url) };
}

function serializeResponse(response: SerializedResponse): object {
  return { statusCode: response.statusCode };
}

function levelFor(_request: IncomingMessage, response: ServerResponse, error?: Error) {
  if (error !== undefined || response.statusCode >= 500) {
    return 'error';
  }
  return response.statusCode >= 400 ? 'warn' : 'info';
}

export function loggerParams(config: ApiConfig): Params {
  return {
    pinoHttp: {
      logger: createLogger({
        service: config.service,
        level: config.logLevel,
        pretty: config.nodeEnv === 'development',
        release: config.release,
      }),
      autoLogging: { ignore: (request) => UNLOGGED_PATHS.has(pathOf(request.url) ?? '') },
      customLogLevel: levelFor,
      serializers: { req: serializeRequest, res: serializeResponse },
    },
  };
}

/**
 * Structured request logging (one line per response, with the request id Fastify
 * assigned) and the `PinoLogger` that services inject, which binds that id to
 * every line logged while the request is handled.
 *
 * A dynamic module on purpose: nestjs-pino creates a provider for every
 * `@InjectPinoLogger(context)` it has seen when `forRootAsync` runs, so it must run
 * after every service module has been loaded — i.e. from `AppModule.forRoot()`.
 */
@Module({})
export class LoggingModule {
  static forRoot(): DynamicModule {
    return {
      module: LoggingModule,
      imports: [
        LoggerModule.forRootAsync({
          inject: [API_CONFIG],
          useFactory: (config: ApiConfig) => loggerParams(config),
        }),
      ],
    };
  }
}
