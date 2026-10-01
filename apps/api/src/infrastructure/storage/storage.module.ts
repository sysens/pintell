import { Global, Inject, Module } from '@nestjs/common';
import { ObjectStore } from '@pintell/documents/storage';

import type { ApiConfig } from '../../config/api-config.js';
import { API_CONFIG } from '../../config/config.module.js';

/** Token of the R2/MinIO `ObjectStore` (presigned uploads and downloads). */
export const OBJECT_STORE = Symbol('OBJECT_STORE');

export const InjectObjectStore = (): PropertyDecorator & ParameterDecorator => Inject(OBJECT_STORE);

@Global()
@Module({
  providers: [
    {
      provide: OBJECT_STORE,
      inject: [API_CONFIG],
      useFactory: (config: ApiConfig): ObjectStore => ObjectStore.fromConfig(config.storage),
    },
  ],
  exports: [OBJECT_STORE],
})
export class StorageModule {}
