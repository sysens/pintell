import { type DynamicModule, Global, Inject, Module } from '@nestjs/common';

import type { ApiConfig } from './api-config.js';

/** Injection token of the validated `ApiConfig`. */
export const API_CONFIG = Symbol('API_CONFIG');

/** `constructor(@InjectConfig() private readonly config: ApiConfig)` */
export const InjectConfig = (): PropertyDecorator & ParameterDecorator => Inject(API_CONFIG);

/**
 * Provides the configuration parsed at boot. It is parsed before Nest starts
 * (see bootstrap.ts), so a missing variable stops the process with one aggregated
 * message instead of surfacing later as a provider failure.
 */
@Global()
@Module({})
export class ApiConfigModule {
  static forRoot(config: ApiConfig): DynamicModule {
    return {
      module: ApiConfigModule,
      providers: [{ provide: API_CONFIG, useValue: config }],
      exports: [API_CONFIG],
    };
  }
}
