import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { verifyToken } from '@clerk/backend';
import { TokenVerificationError } from '@clerk/backend/errors';
import { ensureError } from '@pintell/contracts';
import { InjectPinoLogger } from 'nestjs-pino';
import { z } from 'zod';

import type { ApiConfig } from '../../config/api-config.js';
import { InjectConfig } from '../../config/config.module.js';
import { type Principal, principalFromClaims } from '../../common/auth/principal.js';
import { serviceUnavailable } from '../../common/errors/app-error.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import { SigningKeys } from './signing-keys.js';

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

const jwtHeaderSchema = z.object({ kid: z.string().min(1).max(256) });

/** The `kid` of a JWT's header; null when the token has no readable one. */
export function tokenKeyId(token: string): string | null {
  const [header = ''] = token.split('.', 1);
  try {
    const parsed = jwtHeaderSchema.safeParse(
      JSON.parse(Buffer.from(header, 'base64url').toString('utf8')),
    );
    return parsed.success ? parsed.data.kid : null;
  } catch {
    // Not JSON: not a JWT, so not a session token.
    return null;
  }
}

type KeyChoice =
  | { readonly status: 'key'; readonly pem: string }
  | { readonly status: 'invalid'; readonly reason: string };

/**
 * Always networkless at verification time. With `CLERK_JWT_KEY` the key is
 * configured; without it, the token's `kid` is looked up in Clerk's JWKS as cached
 * by `SigningKeys`, which reads Clerk at most once per short interval however many
 * unknown `kid`s arrive (see signing-keys.ts). `authorizedParties` pins the `azp`
 * claim to our own front ends, so a token minted for another site on the same
 * Clerk instance is refused.
 */
@Injectable()
export class ClerkSessionVerifier extends SessionVerifier implements OnApplicationBootstrap {
  constructor(
    @InjectConfig() private readonly config: ApiConfig,
    @Inject(SigningKeys) private readonly keys: Pick<SigningKeys, 'lookup'>,
    @InjectPinoLogger(ClerkSessionVerifier.name) private readonly logger: LogSink,
  ) {
    super();
  }

  onApplicationBootstrap(): void {
    if (this.config.nodeEnv === 'production' && this.config.clerk.jwtKey === undefined) {
      this.logger.warn(
        { variable: 'CLERK_JWT_KEY' },
        'CLERK_JWT_KEY is not set: session keys are read from the Clerk Backend API and ' +
          'cached in-process; set it (Clerk Dashboard → API keys → JWT public key) so ' +
          'verification never depends on Clerk being reachable',
      );
    }
  }

  async verify(token: string): Promise<SessionVerification> {
    const key = await this.keyFor(token);
    if (key.status === 'invalid') {
      return key;
    }
    let payload: object;
    try {
      payload = await verifyToken(token, {
        authorizedParties: [...this.config.clerk.authorizedParties],
        clockSkewInMs: CLOCK_SKEW_MS,
        jwtKey: key.pem,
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

  private async keyFor(token: string): Promise<KeyChoice> {
    const configured = this.config.clerk.jwtKey;
    if (configured !== undefined) {
      return { status: 'key', pem: configured };
    }
    const kid = tokenKeyId(token);
    if (kid === null) {
      return { status: 'invalid', reason: 'token-invalid' };
    }
    let pem: string | null;
    try {
      pem = await this.keys.lookup(kid);
    } catch (error) {
      throw serviceUnavailable(ensureError(error));
    }
    return pem === null
      ? { status: 'invalid', reason: 'jwk-kid-mismatch' }
      : { status: 'key', pem };
  }
}
