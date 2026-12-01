import { SEARCH_PROVIDERS } from '@pintell/ai/enrichment';
import { type QueueName, queueNameSchema } from '@pintell/jobs';
import { DEFAULT_USER_AGENT } from '@pintell/sources';
import {
  checkProxyEnv,
  proxyConfigFrom,
  proxyEnvSchema,
  type ProxyConfig,
  ebrdCredentialsSchema,
  type EbrdCredentials,
  type EbrdOtpConfig,
} from '@pintell/sources/ebrd';
import type { MirrorMode } from '@pintell/contracts';
import {
  anthropicEnv,
  checkMirrorEnv,
  coreEnv,
  databaseEnv,
  type EnvSource,
  envBoolean,
  envInt,
  envList,
  envUrl,
  geminiEnv,
  parseEnv,
  permifyEnv,
  posthogEnv,
  redisEnv,
  sentryEnv,
  storageEnv,
  telegramEnv,
} from '@pintell/server-kit';
import { z } from 'zod';

import {
  checkWriteMode,
  type MirrorSettings,
  mirrorSettings,
  mirrorWorkerEnvSchema,
} from './mirror-settings.js';
import { tunableEnvSchema, type WorkerTunables, workerTunables } from './tunables.js';

const APP_ENVS = ['development', 'staging', 'production'] as const;

/**
 * Every variable the worker reads. Required integrations (database, Redis,
 * Permify, object storage) fail the boot when missing; optional ones (models,
 * Sentry, PostHog, Telegram) degrade explicitly in the client that uses them.
 *
 * Paid paths are off unless switched on by name: a key present for one feature
 * is never consent to spend it on another (legacy lesson behind
 * `AI_CLASSIFY_ENABLED`, which defaulted to false for the same reason).
 */
export const workerEnvSchema = z
  .object({
    ...coreEnv.shape,
    SERVICE_NAME: coreEnv.shape.SERVICE_NAME.unwrap().default('worker'),
    APP_ENV: z.enum(APP_ENVS).optional(),
    ...databaseEnv.shape,
    ...redisEnv.shape,
    ...permifyEnv.shape,
    ...storageEnv.shape,
    // Required here although optional in the shared fragment: the object store
    // client addresses R2/MinIO through an explicit endpoint, never implicit AWS.
    S3_ENDPOINT: envUrl(['http', 'https']),
    ...anthropicEnv.shape,
    ...geminiEnv.shape,
    ...sentryEnv.shape,
    ...posthogEnv.shape,
    ...telegramEnv.shape,

    /** The queues this process consumes; heavy queues scale on their own replicas. */
    WORKER_QUEUES: envList(queueNameSchema, { min: 1 }).refine(
      (queues) => new Set(queues).size === queues.length,
      'must not name a queue twice',
    ),
    WORKER_HEALTH_PORT: envInt(1, 65_535).default(9464),
    /**
     * How long active jobs may run on after SIGTERM before they are abandoned to
     * BullMQ's stalled-job recovery. Below the orchestrator's stop grace period
     * (60 s for worker-core in docker-compose.prod.yml), so the remaining steps
     * (closing Redis and the pool, flushing Sentry) still fit before SIGKILL.
     */
    WORKER_SHUTDOWN_TIMEOUT_MS: envInt(1000, 600_000).default(45_000),
    /**
     * How the worker introduces itself to every upstream and document host. Put
     * a contact URL in it: an operator who can reach us asks before they block.
     */
    UPSTREAM_USER_AGENT: z.string().trim().min(8).max(200).default(DEFAULT_USER_AGENT),

    /** Register recurring job schedulers at boot. */
    SCHEDULES_ENABLED: envBoolean(true),
    /**
     * On boot, when the mirror holds no notice at all, queue one sync per
     * enabled source instead of waiting for the first schedule tick (legacy
     * `INITIAL_SYNC_ENABLED`, default on).
     */
    INITIAL_SYNC_ENABLED: envBoolean(true),
    /** Store only notices of the focus country group (legacy INGEST_FOCUS_ONLY, default on). */
    INGEST_FOCUS_ONLY: envBoolean(true),
    FOCUS_COUNTRY_GROUP: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z][a-z0-9_]{0,31}$/, 'must be a group key such as cis_plus')
      .default('cis_plus'),
    ADB_SYNC_ENABLED: envBoolean(true),
    /** Invisible browser fallback for ADB projects missing from IATI. */
    ADB_BROWSER_ENABLED: envBoolean(true),
    /** Pass Imperva's check on the ADB CMS in Chromium when it answers instead of the CMS. */
    ADB_CMS_BROWSER_ENABLED: envBoolean(true),
    ADB_BROWSER_PYTHON: z.string().trim().min(1).default('python'),
    EBRD_SYNC_ENABLED: envBoolean(true),
    /**
     * Read the ECEPP section files of open EBRD notices the mirror holds and link
     * them (`capture-ebrd-files`). Off by default: it signs in to ECEPP, registers
     * the account's interest in exercises it opens, and the files it links are
     * read with the model when extraction is on (docs/ECEPP-OPPORTUNITY.md).
     */
    EBRD_FILES_ENABLED: envBoolean(false),
    AIIB_SYNC_ENABLED: envBoolean(true),
    EBRD_EMAIL: ebrdCredentialsSchema.shape.email.optional(),
    EBRD_PASSWORD: ebrdCredentialsSchema.shape.password.optional(),
    /** Gmail mailbox the ECEPP MFA token lands in (duck.com mask forwards here); IMAP app password. */
    EBRD_OTP_GMAIL_USER: z.email().optional(),
    EBRD_OTP_GMAIL_APP_PASSWORD: z.string().min(1).optional(),
    /**
     * Token of the people-data gateway (treg) an expert lookup asks for the present
     * position and the emails; without it lookups are refused as disabled. Paid per call.
     */
    TREG_TOKEN: z.string().min(1).optional(),
    /** The proxy pool ECEPP requests leave through: Webshare, Decodo, or both as one pool. */
    ...proxyEnvSchema.shape,
    BACKFILL_ENABLED: envBoolean(true),
    HARVEST_ENABLED: envBoolean(true),
    /** Escalate unsure rule classifications to Claude (paid). */
    AI_CLASSIFY_ENABLED: envBoolean(false),
    /** Winner websites and team-lead profiles through metered web search (paid). */
    ENRICHMENT_AI_ENABLED: envBoolean(false),
    /** Automatic requirement extraction: the extract-pending sweep and sync follow-ups (paid). */
    EXTRACTION_ENABLED: envBoolean(false),
    /** RFP sections are read as part of the ToR for compliance (a test mode that may be turned off). */
    RFP_IN_TOR_COMPLIANCE: envBoolean(true),
    /** Automatic embedding: the index-pending sweep and index follow-ups (paid). */
    INDEXING_ENABLED: envBoolean(false),
    /**
     * The tender risk radar (docs/RADAR.md): its daily sweep and weekly Panel
     * refresh. No model calls; it reads World Bank pages, so it can be paused.
     */
    RADAR_ENABLED: envBoolean(true),
    /** `auto` is Gemini or nothing; Claude web search is billed and must be chosen by name. */
    AI_SEARCH_PROVIDER: z.enum(['auto', ...SEARCH_PROVIDERS]).default('auto'),
    ...mirrorWorkerEnvSchema.shape,
    ...tunableEnvSchema.shape,
  })
  .refine((env) => (env.EBRD_EMAIL === undefined) === (env.EBRD_PASSWORD === undefined), {
    error: 'EBRD_EMAIL and EBRD_PASSWORD must be configured together',
    path: ['EBRD_EMAIL'],
  })
  .refine(
    (env) =>
      (env.EBRD_OTP_GMAIL_USER === undefined) === (env.EBRD_OTP_GMAIL_APP_PASSWORD === undefined),
    {
      error: 'EBRD_OTP_GMAIL_USER and EBRD_OTP_GMAIL_APP_PASSWORD must be configured together',
      path: ['EBRD_OTP_GMAIL_USER'],
    },
  )
  .refine((env) => env.EBRD_OTP_GMAIL_USER === undefined || env.EBRD_EMAIL !== undefined, {
    error: 'the OTP mailbox needs an ECEPP account (EBRD_EMAIL and EBRD_PASSWORD)',
    path: ['EBRD_OTP_GMAIL_USER'],
  })
  .superRefine(checkProxyEnv)
  .superRefine(checkMirrorEnv)
  .superRefine(checkWriteMode);

export type WorkerEnv = z.output<typeof workerEnvSchema>;

/** Validates the environment; throws `EnvValidationError` naming every bad variable. */
export function loadWorkerEnv(source?: EnvSource): WorkerEnv {
  return parseEnv(workerEnvSchema, source);
}

/** Switches the processors consult; derived once from the environment. */
export interface FeatureFlags {
  readonly schedules: boolean;
  readonly initialSync: boolean;
  readonly ingestFocusOnly: boolean;
  readonly focusCountryGroup: string;
  readonly adbSync: boolean;
  readonly ebrdSync: boolean;
  /** ECEPP section files of open EBRD notices, linked by `capture-ebrd-files`. */
  readonly ebrdFiles: boolean;
  readonly aiibSync: boolean;
  readonly backfill: boolean;
  readonly harvest: boolean;
  readonly aiClassify: boolean;
  readonly enrichmentAi: boolean;
  readonly extraction: boolean;
  readonly rfpInTorCompliance: boolean;
  readonly indexing: boolean;
  readonly radar: boolean;
  /** Pintell's own aggregation (`INGEST_ENABLED`, `AGGREGATE_JOBS`). */
  readonly ingest: boolean;
  readonly mirror: MirrorMode;
}

/** What the runtime and processors need to know about this process. */
export interface WorkerSettings {
  readonly release: string;
  readonly environment: string;
  readonly queues: readonly QueueName[];
  readonly healthPort: number;
  readonly shutdownTimeoutMs: number;
  readonly consoleUrl: string | null;
  readonly userAgent: string;
  readonly adbBrowser: {
    /** Read ADB project pages in Chromium. */
    readonly enabled: boolean;
    /** Pass Imperva's check on the CMS in Chromium. */
    readonly cmsClearance: boolean;
    readonly python: string;
  };
  /** Absent connects to ECEPP directly. */
  readonly proxy?: ProxyConfig;
  /** Absent leaves expert lookups disabled. */
  readonly tregToken?: string;
  readonly ebrdCredentials?: EbrdCredentials;
  /** Reads the ECEPP MFA token from this Gmail mailbox; absent leaves MFA logins failing. */
  readonly ebrdOtp?: EbrdOtpConfig;
  readonly features: FeatureFlags;
  readonly tunables: WorkerTunables;
  readonly mirror: MirrorSettings;
}

export function workerSettings(env: WorkerEnv): WorkerSettings {
  const proxy = proxyConfigFrom(env);
  return {
    release: env.RELEASE ?? 'unknown',
    environment: env.SENTRY_ENVIRONMENT ?? env.APP_ENV ?? env.NODE_ENV,
    queues: env.WORKER_QUEUES,
    healthPort: env.WORKER_HEALTH_PORT,
    shutdownTimeoutMs: env.WORKER_SHUTDOWN_TIMEOUT_MS,
    consoleUrl: env.CONSOLE_URL ?? null,
    userAgent: env.UPSTREAM_USER_AGENT,
    adbBrowser: {
      enabled: env.ADB_BROWSER_ENABLED,
      cmsClearance: env.ADB_CMS_BROWSER_ENABLED,
      python: env.ADB_BROWSER_PYTHON,
    },
    ...(env.EBRD_EMAIL === undefined || env.EBRD_PASSWORD === undefined
      ? {}
      : {
          ebrdCredentials: { email: env.EBRD_EMAIL, password: env.EBRD_PASSWORD },
        }),
    ...(env.EBRD_OTP_GMAIL_USER === undefined || env.EBRD_OTP_GMAIL_APP_PASSWORD === undefined
      ? {}
      : {
          ebrdOtp: {
            user: env.EBRD_OTP_GMAIL_USER,
            appPassword: env.EBRD_OTP_GMAIL_APP_PASSWORD,
          },
        }),
    ...(proxy === undefined ? {} : { proxy }),
    ...(env.TREG_TOKEN === undefined ? {} : { tregToken: env.TREG_TOKEN }),
    features: {
      schedules: env.SCHEDULES_ENABLED,
      initialSync: env.INITIAL_SYNC_ENABLED,
      ingestFocusOnly: env.INGEST_FOCUS_ONLY,
      focusCountryGroup: env.FOCUS_COUNTRY_GROUP,
      adbSync: env.ADB_SYNC_ENABLED,
      ebrdSync: env.EBRD_SYNC_ENABLED,
      ebrdFiles: env.EBRD_FILES_ENABLED,
      aiibSync: env.AIIB_SYNC_ENABLED,
      backfill: env.BACKFILL_ENABLED,
      harvest: env.HARVEST_ENABLED,
      aiClassify: env.AI_CLASSIFY_ENABLED,
      enrichmentAi: env.ENRICHMENT_AI_ENABLED,
      extraction: env.EXTRACTION_ENABLED,
      rfpInTorCompliance: env.RFP_IN_TOR_COMPLIANCE,
      indexing: env.INDEXING_ENABLED,
      radar: env.RADAR_ENABLED,
      ingest: env.INGEST_ENABLED,
      mirror: env.MIRROR_MODE,
    },
    tunables: workerTunables(env),
    mirror: mirrorSettings(env),
  };
}
