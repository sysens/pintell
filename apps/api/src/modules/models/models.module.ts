import { Logger, Module } from '@nestjs/common';
import { aiCallSink, type DatabaseHandle } from '@pintell/db';

import { DATABASE } from '../../infrastructure/database/database.module.js';
import { loadModelConfig } from './model-config.js';
import { ModelRuntime } from './model-runtime.js';

/**
 * Model clients for the interactive paid paths (chat, search embeddings, ToR
 * letters). Imported by the modules that use them; configuration is read from
 * the environment once, at boot (see README, "Model configuration").
 */
@Module({
  providers: [
    {
      provide: ModelRuntime,
      // Every model call is logged to ai_calls for the console's AI usage page.
      useFactory: (database: DatabaseHandle) => {
        const logger = new Logger('AiCalls');
        const calls = aiCallSink(database.db, (error, call) => {
          logger.warn({ err: error, feature: call.feature }, 'AI call not recorded');
        });
        return ModelRuntime.fromConfig(loadModelConfig(), calls);
      },
      inject: [DATABASE],
    },
  ],
  exports: [ModelRuntime],
})
export class ModelsModule {}
