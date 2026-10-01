import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';

import { AppError } from '../errors/app-error.js';
import { type AccessRequirement, AccessRequirements } from './access.decorators.js';
import { AccessPolicy } from './access-policy.service.js';

/**
 * Global guard, last in the chain (after authentication and rate limiting, so
 * throttled or anonymous callers never cost a Permify round trip). Enforces the
 * `@Require…()` decorators on the handler and its controller.
 */
@Injectable()
export class AuthorizationGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly policy: AccessPolicy,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') {
      return true;
    }
    // Class-level and method-level lists are concatenated; none declared yields [].
    const requirements: readonly AccessRequirement[] = this.reflector.getAllAndMerge(
      AccessRequirements,
      [context.getClass(), context.getHandler()],
    );
    if (requirements.length === 0) {
      return true;
    }
    const principal = context.switchToHttp().getRequest<FastifyRequest>().principal ?? null;
    if (principal === null) {
      throw new AppError('not_authenticated', 401);
    }
    for (const requirement of requirements) {
      await this.policy.assert(principal, requirement);
    }
    return true;
  }
}
