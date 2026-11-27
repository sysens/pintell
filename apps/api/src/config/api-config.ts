import type { AuthzConfig } from '@pintell/authz';
import type { StorageConfig } from '@pintell/documents/storage';
import {
  checkMirrorEnv,
  clerkEnv,
  coreEnv,
  databaseEnv,
  type EnvSource,
  envBoolean,
  envInt,
  envList,
  type LogLevel,
  type MirrorConnection,
  mirrorConnection,
  mirrorEnv,
  type NodeEnv,
  originSchema,
  parseEnv,
  permifyEnv,
  posthogEnv,
  redisEnv,
  storageEnv,
} from '@pintell/server-kit';
import { z } from 'zod';

/**
 * Clerk's JWT verification key (Dashboard → API keys → PEM public key). Env files
 * often carry it on one line with literal `\n`; both spellings are accepted.
 */
const pemPublicKeySchema = z
  .string()
  .transform((value) => value.replaceAll('\\n', '\n'))
  .pipe(
    z
      .string()
      .regex(
        /^-----BEGIN PUBLIC KEY-----\n[\s\S]+\n-----END PUBLIC KEY-----\s*$/,
        'must be a PEM public key',
      ),
  );

/** Every variable the API reads (root `.env.example`, plus the API-only ones below). */
export const apiEnvSchema = z.object({
  ...coreEnv.shape,
  SERVICE_NAME: coreEnv.shape.SERVICE_NAME.unwrap().default('api'),
  ...databaseEnv.shape,
  /**
   * Postgres cancels a statement running longer than this (0 = no limit). Below the
   * 30 s handler timeout, which answers the client but cannot cancel the query:
   * without it, slow anonymous queries could hold every pooled connection.
   */
  DATABASE_STATEMENT_TIMEOUT_MS: envInt(0, 600_000).default(25_000),
  /** Postgres ends a session left idle inside an open transaction this long (0 = never). */
  DATABASE_IDLE_IN_TRANSACTION_TIMEOUT_MS: envInt(0, 3_600_000).default(60_000),
  ...redisEnv.shape,
  ...clerkEnv.shape,
  /**
   * Recommended in production: verification never depends on Clerk. Without it the
   * JWKS is read from Clerk's Backend API and cached (infrastructure/clerk/signing-keys.ts).
   */
  CLERK_JWT_KEY: pemPublicKeySchema.optional(),
  ...permifyEnv.shape,
  ...storageEnv.shape,
  ...posthogEnv.shape,
  PORT: envInt(1, 65_535).default(4000),
  HOST: z.string().min(1).default('0.0.0.0'),
  /**
   * Reverse proxies in front of the API whose `X-Forwarded-For` entries are trusted
   * (the nearest must connect from a private address). 1 = Traefik only; set 2 when
   * Traefik appends the Cloudflare edge address after the client's.
   */
  TRUSTED_PROXY_HOPS: envInt(0, 5).default(1),
  /** Browser origins allowed to call the API; empty disables CORS entirely. */
  CORS_ALLOWED_ORIGINS: envList(originSchema).default([]),
  /**
   * After SIGTERM, how long readiness answers 503 while requests are still served,
   * so the load balancer stops routing here before the listener closes.
   */
  SHUTDOWN_DRAIN_MS: envInt(0, 60_000).default(5000),
  /**
   * Anonymous calls from loopback/private addresses skip rate limiting: they are our
   * own services (the web app's server-side rendering), which would otherwise share
   * one IP bucket for every visitor. Public traffic arrives through the proxy with
   * its real address.
   */
  RATE_LIMIT_EXEMPT_PRIVATE_NETWORKS: envBoolean(true),
  /**
   * Offers the lookup of an expert's present work and contacts (paid per lookup at a
   * people-data provider). The worker makes the calls and needs `TREG_TOKEN`; turn this
   * on only where the worker has it.
   */
  EXPERT_LOOKUP_ENABLED: envBoolean(false),
  /**
   * The IFI Aggregator (docs/MIRROR.md): the API receives its webhooks, copies a
   * mirrored document's bytes on first read, and reports the mirror to the
   * console. Off by default; the worker reads the same variables.
   */
  ...mirrorEnv.shape,
});

/**
 * With no trusted hop, `request.ip` is the socket peer: behind a proxy that is the
 * proxy's private address for every visitor, so the exemption above would switch
 * rate limiting off for all anonymous traffic. One hop is safe without a proxy too,
 * because a hop is only believed when the peer itself is on a private network.
 */
const apiEnvWithRules = apiEnvSchema.superRefine(checkMirrorEnv).superRefine((env, context) => {
  if (env.TRUSTED_PROXY_HOPS === 0 && env.RATE_LIMIT_EXEMPT_PRIVATE_NETWORKS) {
    context.addIssue({
      code: 'custom',
      path: ['TRUSTED_PROXY_HOPS'],
      message:
        'must be at least 1 while RATE_LIMIT_EXEMPT_PRIVATE_NETWORKS=true (behind a proxy every ' +
        'client would resolve to its private address and skip rate limiting); set ' +
        'RATE_LIMIT_EXEMPT_PRIVATE_NETWORKS=false to run with 0',
    });
  }
});

export type ApiEnv = z.output<typeof apiEnvSchema>;

export interface ApiConfig {
  readonly nodeEnv: NodeEnv;
  readonly service: string;
  /** Build identifier (git SHA); `dev` when unset. */
  readonly release: string;
  readonly logLevel: LogLevel;
  readonly http: {
    readonly port: number;
    readonly host: string;
    readonly corsOrigins: readonly string[];
    readonly shutdownDrainMs: number;
    readonly trustedProxyHops: number;
  };
  readonly database: {
    readonly url: string;
    readonly poolMax: number;
    /** 0 = not set (the server default applies). */
    readonly statementTimeoutMs: number;
    readonly idleInTransactionTimeoutMs: number;
  };
  readonly redisUrl: string;
  readonly clerk: {
    readonly secretKey: string;
    readonly publishableKey: string;
    readonly webhookSigningSecret: string;
    readonly authorizedParties: readonly string[];
    readonly jwtKey: string | undefined;
  };
  readonly permify: AuthzConfig;
  /** Lower-cased e-mails granted `platform#super_admin` once verified in Clerk. */
  readonly superAdminEmails: ReadonlySet<string>;
  readonly storage: StorageConfig;
  readonly posthog: { readonly key: string | undefined; readonly host: string };
  readonly rateLimit: { readonly exemptPrivateNetworks: boolean };
  /** Whether members may ask for an expert's present work and contacts to be looked up. */
  readonly expertLookupEnabled: boolean;
  readonly mirror: MirrorConnection;
}

/** Maps validated variables onto the structure the modules consume. */
export function toApiConfig(env: ApiEnv): ApiConfig {
  return {
    nodeEnv: env.NODE_ENV,
    service: env.SERVICE_NAME,
    release: env.RELEASE ?? 'dev',
    logLevel: env.LOG_LEVEL,
    http: {
      port: env.PORT,
      host: env.HOST,
      corsOrigins: env.CORS_ALLOWED_ORIGINS,
      shutdownDrainMs: env.SHUTDOWN_DRAIN_MS,
      trustedProxyHops: env.TRUSTED_PROXY_HOPS,
    },
    database: {
      url: env.DATABASE_URL,
      poolMax: env.DATABASE_POOL_MAX,
      statementTimeoutMs: env.DATABASE_STATEMENT_TIMEOUT_MS,
      idleInTransactionTimeoutMs: env.DATABASE_IDLE_IN_TRANSACTION_TIMEOUT_MS,
    },
    redisUrl: env.REDIS_URL,
    clerk: {
      secretKey: env.CLERK_SECRET_KEY,
      publishableKey: env.CLERK_PUBLISHABLE_KEY,
      webhookSigningSecret: env.CLERK_WEBHOOK_SIGNING_SECRET,
      authorizedParties: env.CLERK_AUTHORIZED_PARTIES,
      jwtKey: env.CLERK_JWT_KEY,
    },
    permify: {
      endpoint: env.PERMIFY_ENDPOINT,
      tenantId: env.PERMIFY_TENANT,
      insecure: env.PERMIFY_INSECURE,
      timeoutMs: env.PERMIFY_TIMEOUT_MS,
      token: env.PERMIFY_API_TOKEN,
    },
    superAdminEmails: new Set(env.PLATFORM_SUPER_ADMIN_EMAILS),
    storage: {
      // Absent means AWS S3 itself, whose regional endpoint is derived from the region.
      endpoint: env.S3_ENDPOINT ?? `https://s3.${env.S3_REGION}.amazonaws.com`,
      region: env.S3_REGION,
      bucket: env.S3_BUCKET,
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
    },
    posthog: { key: env.POSTHOG_KEY, host: env.POSTHOG_HOST },
    rateLimit: { exemptPrivateNetworks: env.RATE_LIMIT_EXEMPT_PRIVATE_NETWORKS },
    expertLookupEnabled: env.EXPERT_LOOKUP_ENABLED,
    mirror: mirrorConnection(env),
  };
}

/**
 * Reads and validates the environment. Throws `EnvValidationError` naming every
 * invalid variable at once, so a bad deploy fails at boot with one message.
 */
export function loadApiConfig(source: EnvSource = process.env): ApiConfig {
  return toApiConfig(parseEnv(apiEnvWithRules, source));
}
