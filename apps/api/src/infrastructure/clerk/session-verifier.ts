import { Injectable } from '@nestjs/common';
import { verifyToken } from '@clerk/backend';
import { TokenVerificationError } from '@clerk/backend/errors';
import { ensureError } from '@pintell/contracts';

import type { ApiConfig } from '../../config/api-config.js';
import { InjectConfig } from '../../config/config.module.js';
import { type Principal, principalFromClaims } from '../../common/auth/principal.js';
import { serviceUnavailable } from '../../common/errors/app-error.js';

export type SessionVerification =
  | { readonly status: 'valid'; readonly principal: Principal }
  /** Expired, forged, for another app (`azp`), or not a session token at all. */
  | { readonly status: 'invalid'; readonly reason: string }
  /** Signed in but with an unfinished session task; treated as signed out. */
  | { readonly status: 'pending' };

/**
 * Verifies a Clerk session JWT. Abstract so tests and other identity sources can
 * stand in (`{ provide: SessionVerifier, useValue: … }`).
 */
export abstract class SessionVerifier {
  abstract verify(token: string): Promise<SessionVerification>;
}

/**
 * Session tokens live 60 s; 5 s of skew absorbs clock drift between Clerk and our
 * hosts without meaningfully extending a token's life.
 */
const CLOCK_SKEW_MS = 5000;

/** Reasons that mean "we could not check", not "the token is bad": answered with 503. */
const KEY_UNAVAILABLE_REASONS = new Set([
  'jwk-remote-failed-to-load',
  'jwk-failed-to-resolve',
  'secret-key-invalid',
]);

/**
 * Networkless when `CLERK_JWT_KEY` is set; otherwise the JWKS is fetched from
 * Clerk once and cached in-process by @clerk/backend. `authorizedParties` pins the
 * `azp` claim to our own front ends, so a token minted for another site on the same
 * Clerk instance is refused.
 */
@Injectable()
export class ClerkSessionVerifier extends SessionVerifier {
  constructor(@InjectConfig() private readonly config: ApiConfig) {
    super();
  }

  async verify(token: string): Promise<SessionVerification> {
    const { clerk } = this.config;
    let payload: object;
    try {
      payload = await verifyToken(token, {
        authorizedParties: [...clerk.authorizedParties],
        clockSkewInMs: CLOCK_SKEW_MS,
        ...(clerk.jwtKey === undefined ? { secretKey: clerk.secretKey } : { jwtKey: clerk.jwtKey }),
      });
    } catch (error) {
      const failure = ensureError(error);
      if (failure instanceof TokenVerificationError) {
        if (KEY_UNAVAILABLE_REASONS.has(failure.reason)) {
          throw serviceUnavailable(failure);
        }
        return { status: 'invalid', reason: failure.reason };
      }
      throw serviceUnavailable(failure);
    }
    const claims = principalFromClaims(payload);
    switch (claims.status) {
      case 'active':
        return { status: 'valid', principal: claims.principal };
      case 'pending':
        return { status: 'pending' };
      case 'malformed':
        return { status: 'invalid', reason: 'claims-malformed' };
    }
  }
}
