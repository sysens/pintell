import { Global, Inject, Injectable, Module, type OnApplicationShutdown } from '@nestjs/common';
import { type Analytics, createPostHog } from '@pintell/server-kit';

import type { ApiConfig } from '../../config/api-config.js';
import { API_CONFIG } from '../../config/config.module.js';

/** Token of the server-side PostHog client (a no-op when `POSTHOG_KEY` is unset). */
export const ANALYTICS = Symbol('ANALYTICS');

export const InjectAnalytics = (): PropertyDecorator & ParameterDecorator => Inject(ANALYTICS);

/** Queued events are flushed on shutdown, or the last few seconds of events are lost. */
@Injectable()
class AnalyticsLifecycle implements OnApplicationShutdown {
  constructor(@InjectAnalytics() private readonly analytics: Analytics) {}

  async onApplicationShutdown(): Promise<void> {
    await this.analytics.shutdown(3000);
  }
}

@Global()
@Module({
  providers: [
    {
      provide: ANALYTICS,
      inject: [API_CONFIG],
      useFactory: (config: ApiConfig): Analytics =>
        createPostHog({ key: config.posthog.key, host: config.posthog.host }),
    },
    AnalyticsLifecycle,
  ],
  exports: [ANALYTICS],
})
export class AnalyticsModule {}
