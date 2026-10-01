import { type DynamicModule, Module } from '@nestjs/common';
import { SentryModule } from '@sentry/nestjs/setup';

import { HttpPipelineModule } from './common/http-pipeline.module.js';
import type { ApiConfig } from './config/api-config.js';
import { ApiConfigModule } from './config/config.module.js';
import { AnalyticsModule } from './infrastructure/analytics/analytics.module.js';
import { AuditModule } from './infrastructure/audit/audit.service.js';
import { AuthzModule } from './infrastructure/authz/authz.module.js';
import { CacheModule } from './infrastructure/cache/cache.service.js';
import { ClerkModule } from './infrastructure/clerk/clerk.module.js';
import { DatabaseModule } from './infrastructure/database/database.module.js';
import { LifecycleModule } from './infrastructure/lifecycle/lifecycle.module.js';
import { LoggingModule } from './infrastructure/logging/logging.module.js';
import { QueueModule } from './infrastructure/queue/queue.module.js';
import { QuotaModule } from './infrastructure/quota/quota.module.js';
import { RedisModule } from './infrastructure/redis/redis.module.js';
import { StorageModule } from './infrastructure/storage/storage.module.js';
import { FEATURE_MODULES } from './modules/feature-modules.js';

/**
 * Root module. Infrastructure modules are global: a feature module injects
 * `DATABASE`, `JobsService`, `CacheService`, `PermissionsService`, … directly.
 */
@Module({})
export class AppModule {
  static forRoot(config: ApiConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ApiConfigModule.forRoot(config),
        LoggingModule.forRoot(),
        // Names Sentry transactions after the route pattern, not the raw URL.
        SentryModule.forRoot(),
        LifecycleModule,
        DatabaseModule,
        RedisModule,
        QueueModule,
        StorageModule,
        AuthzModule,
        ClerkModule,
        AnalyticsModule,
        AuditModule,
        CacheModule,
        QuotaModule,
        HttpPipelineModule,
        ...FEATURE_MODULES,
      ],
    };
  }
}
