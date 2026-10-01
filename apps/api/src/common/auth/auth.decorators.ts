import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';

import { AppError } from '../errors/app-error.js';
import type { Principal } from './principal.js';

/**
 * - `required` (default for every route): a valid session token or 401.
 * - `optional`: anonymous callers pass with `principal = null`; a token that is
 *   present must still be valid (so an expired one is refreshed, not ignored).
 * - `public`: the Authorization header is not read at all (health, webhooks).
 */
export type AuthMode = 'required' | 'optional' | 'public';

export const AuthModeMetadata = Reflector.createDecorator<AuthMode>();

/** No authentication: health checks, signed webhooks. */
export const Public = (): MethodDecorator & ClassDecorator => AuthModeMetadata('public');

/** Anonymous callers allowed; `@OptionalPrincipal()` is null for them (public tender pages). */
export const OptionalAuth = (): MethodDecorator & ClassDecorator => AuthModeMetadata('optional');

function principalOf(context: ExecutionContext): Principal | null {
  return context.switchToHttp().getRequest<FastifyRequest>().principal ?? null;
}

/** The authenticated caller. Throws 401 if used on a route that let an anonymous caller in. */
export const CurrentPrincipal = createParamDecorator(
  (_data: undefined, context: ExecutionContext): Principal => {
    const principal = principalOf(context);
    if (principal === null) {
      throw new AppError('not_authenticated', 401);
    }
    return principal;
  },
);

/** The caller on an `@OptionalAuth()` route, or null when anonymous. */
export const OptionalPrincipal = createParamDecorator(
  (_data: undefined, context: ExecutionContext): Principal | null => principalOf(context),
);
