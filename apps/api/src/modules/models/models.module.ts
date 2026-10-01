import { Module } from '@nestjs/common';

import { loadModelConfig } from './model-config.js';
import { ModelRuntime } from './model-runtime.js';

/**
 * Model clients for the interactive paid paths (chat, search embeddings, ToR
 * letters). Imported by the modules that use them; configuration is read from
 * the environment once, at boot (see README, "Model configuration").
 */
@Module({
  providers: [
    { provide: ModelRuntime, useFactory: () => ModelRuntime.fromConfig(loadModelConfig()) },
  ],
  exports: [ModelRuntime],
})
export class ModelsModule {}
