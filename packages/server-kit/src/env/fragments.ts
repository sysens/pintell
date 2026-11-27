import { z } from 'zod';

import {
  emailSchema,
  envBoolean,
  envInt,
  envList,
  envNumber,
  envUrl,
  originSchema,
} from './fields.js';

/*
 * Reusable pieces of an app's env schema (variables as in the root
 * .env.example). An app composes the ones it needs:
 *
 *   const env = parseEnv(z.object({ ...coreEnv.shape, ...databaseEnv.shape, ...redisEnv.shape }));
 *
 * Required integrations (database, Redis, Clerk, Permify, storage) fail at
 * boot when missing; optional ones (models, Sentry, PostHog, Telegram) are
 * absent when blank, and the matching client degrades explicitly.
 */

export const NODE_ENVS = ['development', 'test', 'production'] as const;
export type NodeEnv = (typeof NODE_ENVS)[number];

export const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export const coreEnv = z.object({
  NODE_ENV: z.enum(NODE_ENVS).default('development'),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  /** Tags logs, Sentry events and Redis connections (`api`, `worker`). */
  SERVICE_NAME: z
    .string()
    .regex(/^[a-z][a-z0-9-]{1,62}$/, 'must be lower-case letters, digits and dashes')
    .default('pintell'),
  /** Build identifier (git SHA or tag) reported to Sentry and in logs. */
  RELEASE: z.string().max(100).optional(),
});

export const databaseEnv = z.object({
  DATABASE_URL: envUrl(['postgres', 'postgresql']),
  DATABASE_POOL_MAX: envInt(1, 200).default(10),
});

export const redisEnv = z.object({
  REDIS_URL: envUrl(['redis', 'rediss']),
});

/**
 * What svix (standardwebhooks → @stablelib/base64) accepts after `whsec_` when
 * the API boots: the standard alphabet, at least four characters, at most two
 * `=` at the end, and at least one decoded byte. Anything else throws there
 * ("incorrect padding", "incorrect characters") instead of failing validation.
 */
function isSvixKey(key: string): boolean {
  const unpadded = key.replace(/={1,2}$/, '');
  return key.length >= 4 && /^[A-Za-z0-9+/]+$/.test(unpadded) && unpadded.length >= 2;
}

export const clerkEnv = z.object({
  CLERK_SECRET_KEY: z.string().regex(/^sk_(test|live)_\S+$/, 'must be a Clerk secret key (sk_…)'),
  CLERK_PUBLISHABLE_KEY: z
    .string()
    .regex(/^pk_(test|live)_\S+$/, 'must be a Clerk publishable key (pk_…)'),
  CLERK_WEBHOOK_SIGNING_SECRET: z
    .string()
    .regex(/^whsec_\S+$/, 'must be a Svix signing secret (whsec_…)')
    .refine(
      (secret) => isSvixKey(secret.slice('whsec_'.length)),
      'must be whsec_ followed by the base64 key Clerk shows (svix cannot decode this one)',
    ),
  /** Origins allowed to present session tokens (`azp`); an empty list would accept any. */
  CLERK_AUTHORIZED_PARTIES: envList(originSchema, { min: 1 }),
});

export const permifyEnv = z.object({
  /** `host:port` of the gRPC listener. */
  PERMIFY_ENDPOINT: z.string().regex(/^[\w.-]+:\d{1,5}$/, 'must be host:port'),
  PERMIFY_TENANT: z
    .string()
    .regex(/^[a-zA-Z0-9-,]{1,64}$/, 'may contain letters, digits, "-" and "," (at most 64)')
    .default('t1'),
  /** Plaintext gRPC. Secure by default; set true for Permify on a private network. */
  PERMIFY_INSECURE: envBoolean(false),
  /** Pre-shared key when Permify runs with `authn.preshared` enabled. */
  PERMIFY_API_TOKEN: z.string().min(1).optional(),
  PERMIFY_TIMEOUT_MS: envInt(1, 60_000).default(5000),
  /** E-mails granted platform `super_admin` on first sign-in. */
  PLATFORM_SUPER_ADMIN_EMAILS: envList(emailSchema).default([]),
});

export const storageEnv = z.object({
  /** MinIO locally, the R2 account endpoint in production; absent means AWS S3. */
  S3_ENDPOINT: envUrl(['http', 'https']).optional(),
  S3_REGION: z.string().min(1).default('auto'),
  S3_BUCKET: z.string().regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/, 'must be a valid bucket name'),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(8),
  S3_FORCE_PATH_STYLE: envBoolean(false),
});

export const anthropicEnv = z.object({
  ANTHROPIC_API_KEY: z
    .string()
    .regex(/^sk-ant-\S+$/, 'must be an Anthropic API key (sk-ant-…)')
    .optional(),
  /**
   * An OpenAI-compatible gateway serving Claude models (`https://cleanapis.com/v1`),
   * used instead of Anthropic's API when it and its key are both set. Model ids
   * (EXTRACTION_MODEL, CHAT_MODEL, …) are then the gateway's (`claude-sonnet-5`).
   */
  LLM_GATEWAY_URL: envUrl(['https']).optional(),
  LLM_GATEWAY_API_KEY: z.string().min(20, 'is too short to be an API key').optional(),
});

export const geminiEnv = z.object({
  GEMINI_API_KEY: z.string().min(20, 'is too short to be a Gemini API key').optional(),
});

export const sentryEnv = z.object({
  SENTRY_DSN: envUrl(['https', 'http']).optional(),
  /** Defaults to NODE_ENV when absent. */
  SENTRY_ENVIRONMENT: z.string().min(1).max(64).optional(),
  /** Share of requests traced; 0 keeps errors only. */
  SENTRY_TRACES_SAMPLE_RATE: envNumber(0, 1).default(0),
});

export const posthogEnv = z.object({
  POSTHOG_KEY: z
    .string()
    .regex(/^phc_\S+$/, 'must be a PostHog project key (phc_…)')
    .optional(),
  POSTHOG_HOST: envUrl(['https']).default('https://eu.i.posthog.com'),
});

export const telegramEnv = z.object({
  TELEGRAM_BOT_TOKEN: z
    .string()
    .regex(/^\d+:[\w-]{30,}$/, 'must be a bot token (<id>:<secret>)')
    .optional(),
  /** A channel id (`-1001234567890`) or a public `@name`. */
  TELEGRAM_CHANNEL_ID: z
    .string()
    .regex(/^(-?\d+|@[A-Za-z][\w]{4,31})$/, 'must be a chat id or @channel')
    .optional(),
  /**
   * The bot and chat messages from the public contact form go to (a chat id may
   * be a person's: they must have started the bot). Unset, the pair above is used.
   */
  CONTACT_TELEGRAM_BOT_TOKEN: z
    .string()
    .regex(/^\d+:[\w-]{30,}$/, 'must be a bot token (<id>:<secret>)')
    .optional(),
  CONTACT_TELEGRAM_CHAT_ID: z
    .string()
    .regex(/^(-?\d+|@[A-Za-z][\w]{4,31})$/, 'must be a chat id or @channel')
    .optional(),
  TELEGRAM_API_URL: envUrl(['https']).default('https://api.telegram.org'),
  /** Console page linked from operator notices. */
  CONSOLE_URL: envUrl(['http', 'https']).optional(),
});

/**
 * Ceilings on public (non-upload) extraction spend, in US dollars, checked by
 * the worker before it pays for L2 or L3 and reported by the console. Past
 * either one only the free rule layer runs until the UTC day or month turns.
 * An organization's own upload is governed by its token quota instead.
 */
export const extractionSpendEnv = z.object({
  EXTRACTION_DAILY_CAP_USD: envNumber(0, 100_000).default(5),
  EXTRACTION_MONTHLY_CAP_USD: envNumber(0, 1_000_000).default(50),
});
