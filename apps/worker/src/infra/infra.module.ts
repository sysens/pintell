import {
  type ClaudeAccess,
  type ClaudeClient,
  claudeRoute,
  createConfiguredClaudeClient,
  withCallRecorder,
} from '@pintell/ai';
import { ClaudeSearchProvider, selectSearchProvider } from '@pintell/ai/enrichment';
import { createAuthz } from '@pintell/authz';
import { aiCallSink, createDatabase, type Database, type DatabaseHandle } from '@pintell/db';
import { DocumentFetcher, HostThrottle } from '@pintell/documents/fetch';
import { ObjectStore } from '@pintell/documents/storage';
import { createPostHog, createRedis, type Logger, TelegramNotifier } from '@pintell/server-kit';
import { type DynamicModule, Global, Module, type Provider } from '@nestjs/common';

import { contactTelegramConfig } from '../config/contact-telegram.js';
import type { WorkerEnv, WorkerSettings } from '../config/env.js';
import { CacheTags, RedisCacheTags } from './cache-tags.js';
import { Clock, SystemClock } from './clock.js';
import { ErrorReporter, SentryErrorReporter } from './error-reporter.js';
import { GeminiRestSearchProvider } from './gemini-search.js';
import { JobProducer, JobsService } from './job-producer.js';
import { LeaseStore, RedisLeaseStore } from './lease.js';
import {
  ANALYTICS,
  AUTHZ,
  CLAUDE_CLIENT,
  CLAUDE_ROUTE,
  CONTACT_TELEGRAM,
  DATABASE,
  DATABASE_HANDLE,
  LIVENESS_FETCHER,
  LOGGER,
  REDIS_CACHE,
  REDIS_QUEUE,
  SEARCH_PROVIDER,
  WORKER_SETTINGS,
} from './tokens.js';

/** A liveness probe only needs the first bytes: a live host answers, a dead one does not. */
const LIVENESS_MAX_BYTES = 256 * 1024;

/** How this worker reaches Claude: a gateway, Anthropic's API, or not at all. */
export function claudeAccess(env: WorkerEnv): ClaudeAccess {
  return {
    anthropicApiKey: env.ANTHROPIC_API_KEY,
    gatewayUrl: env.LLM_GATEWAY_URL,
    gatewayApiKey: env.LLM_GATEWAY_API_KEY,
  };
}

function connectionProviders(env: WorkerEnv, logger: Logger): Provider[] {
  const service = env.SERVICE_NAME;
  return [
    {
      provide: DATABASE_HANDLE,
      useFactory: (): DatabaseHandle =>
        createDatabase({
          url: env.DATABASE_URL,
          maxConnections: env.DATABASE_POOL_MAX,
          applicationName: `pintell-${service}`,
        }),
    },
    {
      provide: DATABASE,
      useFactory: (handle: DatabaseHandle) => handle.db,
      inject: [DATABASE_HANDLE],
    },
    {
      provide: REDIS_QUEUE,
      useFactory: () => createRedis(env.REDIS_URL, { purpose: 'queue-worker', service, logger }),
    },
    {
      provide: REDIS_CACHE,
      useFactory: () => createRedis(env.REDIS_URL, { purpose: 'cache', service, logger }),
    },
  ];
}

function clientProviders(env: WorkerEnv, settings: WorkerSettings): Provider[] {
  const { harvest } = settings.tunables;
  return [
    {
      provide: ObjectStore,
      useFactory: () =>
        ObjectStore.fromConfig({
          endpoint: env.S3_ENDPOINT,
          region: env.S3_REGION,
          bucket: env.S3_BUCKET,
          accessKeyId: env.S3_ACCESS_KEY_ID,
          secretAccessKey: env.S3_SECRET_ACCESS_KEY,
          forcePathStyle: env.S3_FORCE_PATH_STYLE,
        }),
    },
    {
      provide: AUTHZ,
      useFactory: () =>
        createAuthz({
          endpoint: env.PERMIFY_ENDPOINT,
          tenantId: env.PERMIFY_TENANT,
          insecure: env.PERMIFY_INSECURE,
          timeoutMs: env.PERMIFY_TIMEOUT_MS,
          token: env.PERMIFY_API_TOKEN,
        }),
    },
    {
      provide: ANALYTICS,
      useFactory: () => createPostHog({ key: env.POSTHOG_KEY, host: env.POSTHOG_HOST }),
    },
    {
      provide: TelegramNotifier,
      // Throws on half a configuration (token without channel), failing the boot.
      useFactory: () =>
        new TelegramNotifier({
          botToken: env.TELEGRAM_BOT_TOKEN,
          channelId: env.TELEGRAM_CHANNEL_ID,
          apiUrl: env.TELEGRAM_API_URL,
        }),
    },
    {
      provide: CONTACT_TELEGRAM,
      // Throws on half of the contact pair, failing the boot.
      useFactory: () => new TelegramNotifier(contactTelegramConfig(env)),
    },
    {
      provide: CLAUDE_CLIENT,
      // Every call is logged to ai_calls for the console's AI usage page.
      useFactory: (db: Database, logger: Logger): ClaudeClient | null => {
        const client = createConfiguredClaudeClient(claudeAccess(env));
        return client === null
          ? null
          : withCallRecorder(
              client,
              aiCallSink(db, (error, call) => {
                logger.warn({ err: error, feature: call.feature }, 'AI call not recorded');
              }),
            );
      },
      inject: [DATABASE, LOGGER],
    },
    { provide: CLAUDE_ROUTE, useValue: claudeRoute(claudeAccess(env)) },
    {
      provide: SEARCH_PROVIDER,
      useFactory: (claude: ClaudeClient | null) =>
        selectSearchProvider(env.AI_SEARCH_PROVIDER, {
          gemini:
            env.GEMINI_API_KEY === undefined
              ? null
              : new GeminiRestSearchProvider(env.GEMINI_API_KEY),
          // Claude's web search is a server tool of Anthropic's API; no gateway carries it.
          anthropic:
            claude === null || claudeRoute(claudeAccess(env)) !== 'anthropic'
              ? null
              : new ClaudeSearchProvider(claude),
        }),
      inject: [CLAUDE_CLIENT],
    },
    {
      provide: DocumentFetcher,
      // Legacy HARVEST_MAX_BYTES / HARVEST_HTTP_TIMEOUT; unset keeps the fetcher's 60 MB and 3 min.
      useFactory: () =>
        new DocumentFetcher({
          userAgent: settings.userAgent,
          ...(harvest.maxBytes === undefined ? {} : { maxBytes: harvest.maxBytes }),
          ...(harvest.timeoutMs === undefined ? {} : { totalTimeoutMs: harvest.timeoutMs }),
        }),
    },
    {
      provide: LIVENESS_FETCHER,
      useFactory: () =>
        new DocumentFetcher({
          userAgent: settings.userAgent,
          maxBytes: LIVENESS_MAX_BYTES,
          totalTimeoutMs: 20_000,
          headersTimeoutMs: 10_000,
          bodyTimeoutMs: 10_000,
          connectTimeoutMs: 5000,
        }),
    },
    // One per process: the politeness delay must hold across concurrent jobs.
    {
      provide: HostThrottle,
      useFactory: () =>
        new HostThrottle(
          harvest.perHostDelayMs === undefined ? {} : { delayMs: harvest.perHostDelayMs },
        ),
    },
  ];
}

/**
 * Connections, clients and services every processor may inject. Global, so a
 * processor module (including ones added later for `extract`/`index`) gets
 * them without importing this module. Nothing here closes itself: the
 * shutdown sequence closes each resource in dependency order.
 */
@Global()
@Module({})
export class InfraModule {
  static forRoot(env: WorkerEnv, settings: WorkerSettings, logger: Logger): DynamicModule {
    const providers: Provider[] = [
      { provide: WORKER_SETTINGS, useValue: settings },
      { provide: LOGGER, useValue: logger },
      ...connectionProviders(env, logger),
      ...clientProviders(env, settings),
      { provide: Clock, useClass: SystemClock },
      { provide: ErrorReporter, useClass: SentryErrorReporter },
      { provide: LeaseStore, useClass: RedisLeaseStore },
      { provide: CacheTags, useClass: RedisCacheTags },
      JobsService,
      { provide: JobProducer, useExisting: JobsService },
    ];
    return {
      module: InfraModule,
      providers,
      exports: providers.map((provider) =>
        typeof provider === 'function' ? provider : provider.provide,
      ),
    };
  }
}
