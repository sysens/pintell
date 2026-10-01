import type { Logger } from '@pintell/server-kit';
import { type DynamicModule, Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';

import type { WorkerEnv, WorkerSettings } from './config/env.js';
import { InfraModule } from './infra/infra.module.js';
import { processorModulesFor } from './processors/registry.js';
import { WorkerLifecycle } from './runtime/lifecycle.js';

/**
 * The worker's root module. Only the processor modules of the queues in
 * WORKER_QUEUES are loaded, so a process never builds the clients (or holds
 * the connections) of queues it does not consume; a queue without a module
 * fails here, before anything connects.
 */
@Module({})
export class WorkerModule {
  static forRoot(env: WorkerEnv, settings: WorkerSettings, logger: Logger): DynamicModule {
    return {
      module: WorkerModule,
      imports: [
        // Nest's own lines (module init, errors) through the same pino root,
        // so the process writes one JSON format only.
        LoggerModule.forRoot({ pinoHttp: { logger } }),
        InfraModule.forRoot(env, settings, logger),
        ...processorModulesFor(settings.queues),
      ],
      providers: [WorkerLifecycle],
    };
  }
}
