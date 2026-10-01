import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { PinoLogger } from 'nestjs-pino';

import { SessionVerifier } from '../../infrastructure/clerk/session-verifier.js';
import { AppError } from '../errors/app-error.js';
import { routeMetadata } from '../route-metadata.js';
import { ActivityTracker } from './activity-tracker.js';
import { AuthModeMetadata } from './auth.decorators.js';

/** Adds fields to every log line of the current request (nestjs-pino `assign`). */
export interface RequestLogBinder {
  assign(fields: Readonly<Record<string, string | null>>): void;
}

/** Clerk session tokens are a few hundred bytes; anything far larger is not one. */
const MAX_TOKEN_LENGTH = 8192;
const BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i;

type TokenPresence = { kind: 'absent' } | { kind: 'malformed' } | { kind: 'bearer'; token: string };

export function readBearer(header: string | undefined): TokenPresence {
  if (header === undefined || header.trim() === '') {
    return { kind: 'absent' };
  }
  if (header.length > MAX_TOKEN_LENGTH + 7) {
    return { kind: 'malformed' };
  }
  const match = BEARER.exec(header.trim());
  return match?.[1] === undefined ? { kind: 'malformed' } : { kind: 'bearer', token: match[1] };
}

/**
 * Global guard, first in the chain: authenticates every route unless it says
 * otherwise (`@Public()`, `@OptionalAuth()`), and sets `request.principal`. Closed by
 * default, so a new endpoint is private until someone opens it deliberately.
 * A verified caller is also noted as seen (throttled, never awaited).
 */
@Injectable()
export class ClerkAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: SessionVerifier,
    @Inject(PinoLogger) private readonly requestLog: RequestLogBinder,
    @Inject(ActivityTracker) private readonly activity: Pick<ActivityTracker, 'record'>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') {
      return true;
    }
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    request.principal = null;
    const mode = routeMetadata(this.reflector, AuthModeMetadata, context);
    if (mode === 'public') {
      return true;
    }
    const optional = mode === 'optional';

    const presence = readBearer(request.headers.authorization);
    if (presence.kind === 'absent') {
      if (optional) {
        return true;
      }
      throw new AppError('not_authenticated', 401);
    }
    if (presence.kind === 'malformed') {
      throw new AppError('authentication_failed', 401);
    }

    const verification = await this.verifier.verify(presence.token);
    switch (verification.status) {
      case 'valid': {
        const { principal } = verification;
        request.principal = principal;
        this.requestLog.assign({
          userId: principal.userId,
          organizationId: principal.organizationId,
        });
        this.activity.record(principal);
        return true;
      }
      case 'pending':
        if (optional) {
          return true;
        }
        throw new AppError('not_authenticated', 401);
      case 'invalid':
        throw new AppError('authentication_failed', 401);
    }
  }
}
