import { type ExecutionContext, Injectable } from '@nestjs/common';
import {
  ThrottlerGuard,
  type ThrottlerLimitDetail,
  type ThrottlerRequest,
} from '@nestjs/throttler';

import { AppError } from '../errors/app-error.js';
import { resolvePolicy } from './rate-limit.policies.js';

/**
 * Global guard, second in the chain (after authentication, so signed-in callers
 * are counted per user). Every named throttler is registered, but a request is
 * counted against exactly one of them: the route's `@RateLimit()` policy, else
 * `member` for signed-in callers and `default` for anonymous ones.
 */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  protected override shouldSkip(context: ExecutionContext): Promise<boolean> {
    return Promise.resolve(
      context.getType() !== 'http' || resolvePolicy(this.reflector, context) === 'skip',
    );
  }

  protected override handleRequest(request: ThrottlerRequest): Promise<boolean> {
    if (request.throttler.name !== resolvePolicy(this.reflector, request.context)) {
      return Promise.resolve(true);
    }
    return super.handleRequest(request);
  }

  /** The standard `Retry-After` header is set by the exception filter from this value. */
  protected override throwThrottlingException(
    _context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    return Promise.reject(
      new AppError('throttled', 429, undefined, {
        retryAfterSeconds: Math.max(1, detail.timeToBlockExpire),
      }),
    );
  }
}
