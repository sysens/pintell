import {
  type ExecutionContext,
  Global,
  Module,
  StandardSchemaSerializerInterceptor,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE, Reflector } from '@nestjs/core';
import { ThrottlerModule, type ThrottlerModuleOptions } from '@nestjs/throttler';
import type { Redis } from '@pintell/server-kit';
import type { FastifyRequest } from 'fastify';
import { PinoLogger } from 'nestjs-pino';

import type { ApiConfig } from '../config/api-config.js';
import { API_CONFIG } from '../config/config.module.js';
import { redisScript } from '../infrastructure/redis/lua-script.js';
import { REDIS_CACHE } from '../infrastructure/redis/redis.tokens.js';
import { ActivityStore, ActivityTracker, DrizzleActivityStore } from './auth/activity-tracker.js';
import { ClerkAuthGuard } from './auth/clerk-auth.guard.js';
import { AccessPolicy } from './authz/access-policy.service.js';
import { AuthorizationGuard } from './authz/authorization.guard.js';
import {
  DrizzleOrganizationStatusLookup,
  OrganizationStatusLookup,
} from './authz/organization-status.js';
import { ApiExceptionFilter } from './errors/api-exception.filter.js';
import { createValidationPipe } from './errors/request-validation.js';
import { CacheControlInterceptor } from './http/cache-control.js';
import {
  isPrivateAddress,
  rateLimitKey,
  rateLimitTracker,
  throttlerDefinitions,
} from './rate-limit/rate-limit.policies.js';
import { RateLimitGuard } from './rate-limit/rate-limit.guard.js';
import { RedisThrottlerStorage, THROTTLE_SCRIPT } from './rate-limit/redis-throttler.storage.js';

function requestOf(context: ExecutionContext): FastifyRequest {
  return context.switchToHttp().getRequest<FastifyRequest>();
}

export function throttlerOptions(
  config: ApiConfig,
  redis: Redis,
  logger: PinoLogger,
): ThrottlerModuleOptions {
  logger.setContext(RedisThrottlerStorage.name);
  return {
    throttlers: throttlerDefinitions(),
    storage: new RedisThrottlerStorage(redisScript(redis, THROTTLE_SCRIPT), logger),
    getTracker: (_request: object, context: ExecutionContext) =>
      rateLimitTracker(requestOf(context)),
    generateKey: (_context: ExecutionContext, tracker: string, name: string) =>
      rateLimitKey(name, tracker),
    // See RATE_LIMIT_EXEMPT_PRIVATE_NETWORKS in api-config.ts.
    skipIf: (context: ExecutionContext) => {
      if (!config.rateLimit.exemptPrivateNetworks || context.getType() !== 'http') {
        return false;
      }
      const request = requestOf(context);
      return request.principal === null && isPrivateAddress(request.ip);
    },
  };
}

/**
 * The request pipeline every route goes through, in order:
 *
 *   ClerkAuthGuard → RateLimitGuard → AuthorizationGuard
 *     → validation pipe (`@Body({ schema })`, `@Query({ schema })`, `@Param(…, { schema })`)
 *     → handler → response schema (`@SerializeOptions({ schema })`) → Cache-Control
 *   and ApiExceptionFilter for anything thrown on the way.
 *
 * Guards are listed in one module because Nest runs global guards in registration
 * order. Global so feature modules can inject `AccessPolicy` for resource-level checks.
 */
@Global()
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      imports: [],
      inject: [API_CONFIG, REDIS_CACHE, PinoLogger],
      useFactory: throttlerOptions,
    }),
  ],
  providers: [
    { provide: OrganizationStatusLookup, useClass: DrizzleOrganizationStatusLookup },
    { provide: ActivityStore, useClass: DrizzleActivityStore },
    ActivityTracker,
    AccessPolicy,
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_GUARD, useClass: ClerkAuthGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: AuthorizationGuard },
    {
      provide: APP_INTERCEPTOR,
      inject: [Reflector],
      useFactory: (reflector: Reflector) => new StandardSchemaSerializerInterceptor(reflector),
    },
    { provide: APP_INTERCEPTOR, useClass: CacheControlInterceptor },
  ],
  exports: [AccessPolicy],
})
export class HttpPipelineModule {}
