import * as Sentry from '@sentry/node';

export interface SentryConfig {
  /** Empty or absent: Sentry stays off and every call on the handle is a no-op. */
  readonly dsn?: string | undefined;
  readonly environment: string;
  readonly release?: string | undefined;
  /** Share of transactions traced (0–1); 0 reports errors only. */
  readonly tracesSampleRate?: number;
}

export interface SentryHandle {
  readonly enabled: boolean;
  /** Sends buffered events before exit; resolves false when the timeout was hit. */
  flush(timeoutMs: number): Promise<boolean>;
}

const DISABLED: SentryHandle = {
  enabled: false,
  flush: () => Promise.resolve(true),
};

/**
 * Starts the Sentry Node SDK. Call it before the app imports anything it
 * should instrument (in ESM, from the module passed to `node --import`).
 *
 * Collection is narrowed on purpose: request bodies can carry uploaded tender
 * documents, model inputs and outputs carry vendors' questions and profiles,
 * and cookies and auth headers carry sessions. Errors, stack traces and
 * timings are what Sentry is here for.
 */
export function initSentry(config: SentryConfig): SentryHandle {
  const dsn = config.dsn?.trim() ?? '';
  if (dsn === '') {
    return DISABLED;
  }
  const rate = config.tracesSampleRate ?? 0;
  if (!Number.isFinite(rate) || rate < 0 || rate > 1) {
    throw new RangeError('Sentry tracesSampleRate must be between 0 and 1.');
  }
  Sentry.init({
    dsn,
    environment: config.environment,
    release: config.release,
    tracesSampleRate: rate,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: {
        request: { deny: ['authorization', 'cookie', 'x-api-key', 'svix-signature'] },
        response: { deny: ['set-cookie'] },
      },
      httpBodies: [],
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
    },
  });
  return { enabled: true, flush: (timeoutMs) => Sentry.flush(timeoutMs) };
}
