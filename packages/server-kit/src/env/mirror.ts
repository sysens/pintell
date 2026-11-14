import { MIRROR_MODES, type MirrorMode } from '@pintell/contracts';
import { z } from 'zod';

/*
 * The IFI Aggregator client (docs/MIRROR.md), read by the API (webhook
 * receiver, console status) and the worker (the change-feed mirror). Every
 * variable is optional while MIRROR_MODE is `off`, the default, so a deploy
 * that never configured the aggregator is unchanged; any other mode requires
 * the connection and checks it strictly here. The SDK parses the keys again
 * at boot (`parseClientPrivateKeys`), which also checks the curve points.
 */

const BASE64URL = /^[A-Za-z0-9_-]+$/;

/** A private OKP JWK of one curve: the members the SDK needs, nothing more checked here. */
function privateOkpJwk(curve: 'Ed25519' | 'X25519') {
  return z.looseObject({
    kty: z.literal('OKP'),
    crv: z.literal(curve),
    x: z.string().regex(BASE64URL),
    d: z.string().regex(BASE64URL),
  });
}

const clientKeysShape = z.looseObject({
  signingKey: privateOkpJwk('Ed25519'),
  encryptionKey: privateOkpJwk('X25519'),
});

/** The aggregator's public signing key exactly as its JWKS publishes it. */
export const servicePublicJwkSchema = z.strictObject({
  kty: z.literal('OKP'),
  crv: z.literal('Ed25519'),
  x: z.string().regex(BASE64URL),
  kid: z.string().min(1).max(128),
  alg: z.literal('EdDSA'),
  use: z.literal('sig'),
});

/** JSON text whose parsed value satisfies `shape`; messages never repeat the value (a secret). */
function jsonText(shape: z.ZodType, message: string) {
  return z.string().refine((value) => {
    try {
      return shape.safeParse(JSON.parse(value)).success;
    } catch {
      return false;
    }
  }, message);
}

/** `https://host` (plain `http` only for a local aggregator), without a path. */
const aggregatorOrigin = z
  .url({ protocol: /^https?$/, error: 'must be an http(s) URL' })
  .refine((value) => {
    const url = new URL(value);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    return (
      (url.protocol === 'https:' || local) &&
      url.pathname === '/' &&
      url.search === '' &&
      url.hash === '' &&
      !value.endsWith('/')
    );
  }, 'must be an https origin without a path or trailing slash (http only for localhost)');

export const mirrorEnv = z.object({
  MIRROR_MODE: z.enum(MIRROR_MODES).default('off'),
  /** The aggregator's origin, e.g. https://api-production-9014a.up.railway.app. */
  IFI_BASE_URL: aggregatorOrigin.optional(),
  /** The client id the operator registered (`ifi-admin client create`). */
  IFI_CLIENT_ID: z.string().trim().min(1).max(200).optional(),
  /** The JSON `ifi-sdk keygen` writes: the private signing and encryption JWKs. */
  IFI_CLIENT_KEYS: jsonText(
    clientKeysShape,
    'must be the JSON `ifi-sdk keygen` writes (signingKey: Ed25519, encryptionKey: X25519)',
  ).optional(),
  /**
   * Pins the aggregator's public signing keys (a JSON array of Ed25519 JWKs)
   * instead of reading its JWKS; unset, the SDK reads and caches the JWKS.
   */
  IFI_SERVICE_KEYS: jsonText(
    z.array(servicePublicJwkSchema).min(1),
    'must be a JSON array of public Ed25519 JWKs',
  ).optional(),
});

export type MirrorEnv = z.output<typeof mirrorEnv>;

const REQUIRED_WHEN_ON = ['IFI_BASE_URL', 'IFI_CLIENT_ID', 'IFI_CLIENT_KEYS'] as const;

/** Adds an issue per connection variable a mode other than `off` is missing. */
export function checkMirrorEnv(env: MirrorEnv, context: z.RefinementCtx): void {
  if (env.MIRROR_MODE === 'off') {
    return;
  }
  for (const variable of REQUIRED_WHEN_ON) {
    if (env[variable] === undefined) {
      context.addIssue({
        code: 'custom',
        path: [variable],
        message: `is required while MIRROR_MODE=${env.MIRROR_MODE}`,
      });
    }
  }
}

/** What both apps need to build the aggregator client; null while the mirror is off. */
export interface IfiConnection {
  readonly baseUrl: string;
  readonly clientId: string;
  /** JSON text for `parseClientPrivateKeys`. */
  readonly clientKeys: string;
  /** JSON text of pinned service keys, or null to read the JWKS. */
  readonly serviceKeys: string | null;
}

export interface MirrorConnection {
  readonly mode: MirrorMode;
  readonly connection: IfiConnection | null;
}

/** The validated variables as the apps consume them (call after `checkMirrorEnv` passed). */
export function mirrorConnection(env: MirrorEnv): MirrorConnection {
  if (
    env.MIRROR_MODE === 'off' ||
    env.IFI_BASE_URL === undefined ||
    env.IFI_CLIENT_ID === undefined ||
    env.IFI_CLIENT_KEYS === undefined
  ) {
    return { mode: env.MIRROR_MODE, connection: null };
  }
  return {
    mode: env.MIRROR_MODE,
    connection: {
      baseUrl: env.IFI_BASE_URL,
      clientId: env.IFI_CLIENT_ID,
      clientKeys: env.IFI_CLIENT_KEYS,
      serviceKeys: env.IFI_SERVICE_KEYS ?? null,
    },
  };
}
