/**
 * Injection tokens for values that are not classes. Class-typed dependencies
 * (`Clock`, `JobProducer`, `ObjectStore`, `TelegramNotifier`, `ErrorReporter`,
 * `LeaseStore`, `CacheTags`, `DocumentFetcher`) are injected by their class and
 * need no token.
 *
 * Every token here is provided globally by `InfraModule`, so a processor
 * module (the AI pipeline's `extract`/`index` modules included) injects them
 * without importing anything:
 *
 *   constructor(@Inject(DATABASE) private readonly db: Database) {}
 */

/** `WorkerSettings`: release, consumed queues, feature flags. */
export const WORKER_SETTINGS = Symbol('WorkerSettings');

/** The root pino `Logger`; processors log through the per-job child in `JobContext`. */
export const LOGGER = Symbol('Logger');

/** Drizzle `Database` over the shared pool. */
export const DATABASE = Symbol('Database');

/** `DatabaseHandle` (pool + close); only the shutdown sequence needs it. */
export const DATABASE_HANDLE = Symbol('DatabaseHandle');

/**
 * ioredis connection for BullMQ workers, queues, leases: `maxRetriesPerRequest:
 * null`, so a command waits out a reconnect instead of failing a job halfway.
 */
export const REDIS_QUEUE = Symbol('RedisQueue');

/** ioredis connection that fails fast: cache tags and the heartbeat. */
export const REDIS_CACHE = Symbol('RedisCache');

/** `Authz` (Permify) client. */
export const AUTHZ = Symbol('Authz');

/**
 * The `TelegramNotifier` of the public contact form: its own bot and chat, or
 * the operators' when none is named. The class token stays the operators' one.
 */
export const CONTACT_TELEGRAM = Symbol('ContactTelegram');

/** Server-side product analytics (`Analytics`, a no-op without POSTHOG_KEY). */
export const ANALYTICS = Symbol('Analytics');

/** `ClaudeClient | null`: null without ANTHROPIC_API_KEY. */
export const CLAUDE_CLIENT = Symbol('ClaudeClient');

/** `ClaudeRoute`: whether Claude is reached through a gateway, Anthropic's API, or not at all. */
export const CLAUDE_ROUTE = Symbol('ClaudeRoute');

/** `SearchProvider | null` for web-search enrichment, per AI_SEARCH_PROVIDER. */
export const SEARCH_PROVIDER = Symbol('SearchProvider');

/** `DocumentFetcher` tuned for liveness probes (small body cap, short timeouts). */
export const LIVENESS_FETCHER = Symbol('LivenessFetcher');
