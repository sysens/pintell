import { createPublicKey } from 'node:crypto';

import { ensureError } from '@pintell/contracts';
import { z } from 'zod';

import type { LogSink } from '../../common/logging/log-sink.js';

/** The Backend API endpoint @clerk/backend itself reads when no `jwtKey` is configured. */
const CLERK_JWKS_URL = 'https://api.clerk.com/v1/jwks';
const FETCH_TIMEOUT_MS = 5000;

/** Clerk refreshes its own JWKS cache after five minutes; so do we. */
export const KEYS_TTL_MS = 5 * 60_000;
/**
 * At most one JWKS request per process in this window, whatever the tokens say.
 * Clerk's loader fetches (with five retries) for every token whose `kid` it has
 * not cached, so random `kid`s from anonymous callers used to spend the
 * instance's Backend API rate limit; now they cost a map lookup.
 */
export const MIN_REFRESH_INTERVAL_MS = 10_000;

/** The PEM public key that signs tokens with this `kid`; null when Clerk has no such key. */
export abstract class SigningKeys {
  /** Throws when the keys cannot be read and the `kid` may belong to a key we have not seen. */
  abstract lookup(kid: string): Promise<string | null>;
}

const rsaKeySchema = z.object({
  kid: z.string().min(1),
  kty: z.literal('RSA'),
  n: z.string().min(1),
  e: z.string().min(1),
});

const jwksSchema = z.object({ keys: z.array(z.looseObject({ kid: z.string() })).default([]) });

/**
 * Reads Clerk's signing keys as PEM, the form `verifyToken` accepts as `jwtKey`
 * (verification is then networkless and identical to a configured `CLERK_JWT_KEY`).
 */
export async function fetchClerkSigningKeys(
  secretKey: string,
  signal: AbortSignal,
): Promise<ReadonlyMap<string, string>> {
  const response = await fetch(CLERK_JWKS_URL, {
    headers: { authorization: `Bearer ${secretKey}`, accept: 'application/json' },
    signal: AbortSignal.any([signal, AbortSignal.timeout(FETCH_TIMEOUT_MS)]),
  });
  if (!response.ok) {
    // Drained so the connection can be reused; the body is Clerk's error JSON.
    await response.text();
    throw new Error(`Clerk JWKS request answered ${response.status}`);
  }
  const { keys } = jwksSchema.parse(await response.json());
  const pems = new Map<string, string>();
  for (const key of keys) {
    const rsa = rsaKeySchema.safeParse(key);
    if (rsa.success) {
      const { kid, n, e } = rsa.data;
      const pem = createPublicKey({ key: { kty: 'RSA', n, e }, format: 'jwk' }).export({
        type: 'spki',
        format: 'pem',
      });
      pems.set(kid, pem.toString());
    }
  }
  if (pems.size === 0) {
    throw new Error('Clerk JWKS holds no RSA signing key');
  }
  return pems;
}

export type SigningKeyLoader = (signal: AbortSignal) => Promise<ReadonlyMap<string, string>>;

/**
 * Clerk's JWKS, cached in-process with one request in flight at a time and at
 * most one per `MIN_REFRESH_INTERVAL_MS`:
 *
 * - a known `kid` answers at once, even while the keys are being refreshed in the
 *   background or after a refresh failed (the last keys Clerk served keep
 *   verifying, as a configured `CLERK_JWT_KEY` would, instead of every user
 *   getting a 503 when Clerk is briefly unreachable);
 * - an unknown `kid` waits for a refresh when one is allowed, and is otherwise
 *   refused without network work: invalid when the last read succeeded (Clerk
 *   has no such key), unavailable when it failed (it may be a key we missed).
 *
 * A successful read replaces the whole set, so a key Clerk withdrew stops
 * verifying within `KEYS_TTL_MS`.
 */
export class SigningKeyCache extends SigningKeys {
  private keys: ReadonlyMap<string, string> = new Map();
  private loadedAt = Number.NEGATIVE_INFINITY;
  private attemptedAt = Number.NEGATIVE_INFINITY;
  private lastFailure: Error | null = null;
  private inFlight: Promise<void> | null = null;

  constructor(
    private readonly load: SigningKeyLoader,
    private readonly logger: LogSink,
    private readonly now: () => number = Date.now,
  ) {
    super();
  }

  async lookup(kid: string): Promise<string | null> {
    const known = this.keys.get(kid);
    if (this.refreshDue(known !== undefined)) {
      this.inFlight = this.refresh();
    }
    if (known !== undefined) {
      return known;
    }
    if (this.inFlight !== null) {
      await this.inFlight;
      const loaded = this.keys.get(kid);
      if (loaded !== undefined) {
        return loaded;
      }
    }
    if (this.lastFailure !== null) {
      throw new Error('Clerk signing keys are unavailable', { cause: this.lastFailure });
    }
    return null;
  }

  private refreshDue(known: boolean): boolean {
    const now = this.now();
    if (this.inFlight !== null || now - this.attemptedAt < MIN_REFRESH_INTERVAL_MS) {
      return false;
    }
    return !known || now - this.loadedAt >= KEYS_TTL_MS;
  }

  /** Never rejects: a failure is recorded for `lookup` and logged here. */
  private async refresh(): Promise<void> {
    this.attemptedAt = this.now();
    try {
      this.keys = await this.load(AbortSignal.timeout(FETCH_TIMEOUT_MS));
      this.loadedAt = this.now();
      this.lastFailure = null;
    } catch (error) {
      this.lastFailure = ensureError(error);
      this.logger.warn(
        { err: this.lastFailure, keysHeld: this.keys.size },
        'Clerk signing keys could not be refreshed',
      );
    } finally {
      this.inFlight = null;
    }
  }
}
