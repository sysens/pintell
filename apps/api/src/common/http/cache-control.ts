import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { type Observable, tap } from 'rxjs';

import type { Principal } from '../auth/principal.js';
import { routeMetadata } from '../route-metadata.js';

export interface PublicCacheOptions {
  /** Seconds a shared cache (CDN) may serve the response. Default 60. */
  readonly sMaxAge?: number;
  /** Seconds a stale copy may be served while revalidating. Default 300. */
  readonly staleWhileRevalidate?: number;
}

type CachePolicy =
  | { readonly kind: 'public'; readonly sMaxAge: number; readonly staleWhileRevalidate: number }
  | { readonly kind: 'private' };

export const CachePolicyMetadata = Reflector.createDecorator<CachePolicy>();

export const PRIVATE_NO_STORE = 'private, no-store';

/**
 * Lets the edge cache the response for anonymous callers (public tender pages). A
 * signed-in caller on the same route still gets `private, no-store`, because the
 * response may carry their organization's data.
 */
export const PublicCache = (options: PublicCacheOptions = {}): MethodDecorator & ClassDecorator =>
  CachePolicyMetadata({
    kind: 'public',
    sMaxAge: options.sMaxAge ?? 60,
    staleWhileRevalidate: options.staleWhileRevalidate ?? 300,
  });

export function publicCacheControl(sMaxAge = 60, staleWhileRevalidate = 300): string {
  return `public, s-maxage=${sMaxAge}, stale-while-revalidate=${staleWhileRevalidate}`;
}

/** The header for a successful response under `policy` for this caller. */
export function cacheControlFor(
  policy: CachePolicy | undefined,
  principal: Principal | null,
): string {
  if (policy?.kind === 'public' && principal === null) {
    return publicCacheControl(policy.sMaxAge, policy.staleWhileRevalidate);
  }
  return PRIVATE_NO_STORE;
}

/**
 * Sets `Cache-Control` on every successful response that has not set its own:
 * `private, no-store` unless the route is `@PublicCache()`. Private by default, so
 * no member's data can ever be stored by a shared cache by omission.
 */
@Injectable()
export class CacheControlInterceptor implements NestInterceptor<
  object | undefined,
  object | undefined
> {
  constructor(private readonly reflector: Reflector) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler<object | undefined>,
  ): Observable<object | undefined> {
    if (context.getType() !== 'http') {
      return next.handle();
    }
    const policy = routeMetadata(this.reflector, CachePolicyMetadata, context);
    const http = context.switchToHttp();
    const request = http.getRequest<FastifyRequest>();
    const reply = http.getResponse<FastifyReply>();
    return next.handle().pipe(
      tap(() => {
        if (reply.sent || reply.hasHeader('cache-control')) {
          return;
        }
        const header = cacheControlFor(policy, request.principal);
        void reply.header('cache-control', header);
        if (header !== PRIVATE_NO_STORE) {
          void reply.header('vary', 'accept-language');
        }
      }),
    );
  }
}
