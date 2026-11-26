import { generateKeyPairSync } from 'node:crypto';

import { signJwt } from '@clerk/backend/jwt';
import { describe, expect, it, vi } from 'vitest';

import { AppError } from '../../common/errors/app-error.js';
import { silentLog } from '../../common/logging/log-sink.js';
import { testConfig } from '../../testing/test-config.js';
import { ClerkSessionVerifier, tokenKeyId } from './session-verifier.js';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const PUBLIC_PEM = publicKey.export({ type: 'spki', format: 'pem' }).toString();
const PRIVATE_PEM = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

/**
 * Clerk stamps every session token's protected header with this category, and
 * `verifyToken` refuses a token without it (an OIDC id_token signed by the same
 * instance key carries none; clerk/javascript#10257). A real token always has it.
 */
const SESSION_TOKEN_CATEGORY = 'cl_B7d4PD111AAA';

async function sessionToken(kid: string, claims: Record<string, string> = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return signJwt(
    {
      sub: 'user_1',
      sid: 'sess_1',
      azp: 'http://localhost:3000',
      nbf: now,
      exp: now + 60,
      ...claims,
    },
    PRIVATE_PEM,
    { algorithm: 'RS256', header: { typ: 'JWT', kid, cat: SESSION_TOKEN_CATEGORY } },
  );
}

function verifierWith(lookup: (kid: string) => Promise<string | null>, env = {}) {
  const keys = { lookup: vi.fn(lookup) };
  const warn = vi.fn();
  const verifier = new ClerkSessionVerifier(testConfig(env), keys, { ...silentLog, warn });
  return { verifier, keys, warn };
}

describe('ClerkSessionVerifier', () => {
  it('verifies a session token with the key its kid names, without asking Clerk', async () => {
    const { verifier, keys } = verifierWith((kid) =>
      Promise.resolve(kid === 'ins_1' ? PUBLIC_PEM : null),
    );
    await expect(verifier.verify(await sessionToken('ins_1'))).resolves.toEqual({
      status: 'valid',
      principal: {
        userId: 'user_1',
        sessionId: 'sess_1',
        organizationId: null,
        organizationRole: null,
      },
    });
    expect(keys.lookup).toHaveBeenCalledWith('ins_1');
  });

  it('refuses an unknown kid and a token for another site as invalid', async () => {
    const { verifier } = verifierWith((kid) =>
      Promise.resolve(kid === 'ins_1' ? PUBLIC_PEM : null),
    );
    await expect(verifier.verify(await sessionToken('ins_random'))).resolves.toEqual({
      status: 'invalid',
      reason: 'jwk-kid-mismatch',
    });
    await expect(
      verifier.verify(await sessionToken('ins_1', { azp: 'https://evil.example' })),
    ).resolves.toMatchObject({ status: 'invalid' });
  });

  it('refuses a token without a readable header before any key lookup', async () => {
    const { verifier, keys } = verifierWith(() => Promise.resolve(PUBLIC_PEM));
    await expect(verifier.verify('bm90IGpzb24.e30.c2ln')).resolves.toEqual({
      status: 'invalid',
      reason: 'token-invalid',
    });
    expect(keys.lookup).not.toHaveBeenCalled();
  });

  it('answers 503 when the keys cannot be read', async () => {
    const { verifier } = verifierWith(() => Promise.reject(new Error('Clerk is down')));
    await expect(verifier.verify(await sessionToken('ins_1'))).rejects.toSatisfy(
      (error: Error) => error instanceof AppError && error.status === 503,
    );
  });

  it('uses CLERK_JWT_KEY when configured and never looks keys up', async () => {
    const { verifier, keys } = verifierWith(() => Promise.resolve(null), {
      CLERK_JWT_KEY: PUBLIC_PEM.trim().replaceAll('\n', '\\n'),
    });
    await expect(verifier.verify(await sessionToken('any_kid'))).resolves.toMatchObject({
      status: 'valid',
    });
    expect(keys.lookup).not.toHaveBeenCalled();
  });

  it('warns at boot in production when CLERK_JWT_KEY is missing', () => {
    const production = verifierWith(() => Promise.resolve(null), { NODE_ENV: 'production' });
    production.verifier.onApplicationBootstrap();
    expect(production.warn).toHaveBeenCalledTimes(1);
    const configured = verifierWith(() => Promise.resolve(null), {
      NODE_ENV: 'production',
      CLERK_JWT_KEY: PUBLIC_PEM.trim().replaceAll('\n', '\\n'),
    });
    configured.verifier.onApplicationBootstrap();
    const development = verifierWith(() => Promise.resolve(null));
    development.verifier.onApplicationBootstrap();
    expect(configured.warn).not.toHaveBeenCalled();
    expect(development.warn).not.toHaveBeenCalled();
  });
});

describe('tokenKeyId', () => {
  it('reads the kid of a JWT header and nothing else', async () => {
    expect(tokenKeyId(await sessionToken('ins_9'))).toBe('ins_9');
    expect(tokenKeyId('e30.e30.sig')).toBeNull();
    expect(tokenKeyId('%%%')).toBeNull();
  });
});
