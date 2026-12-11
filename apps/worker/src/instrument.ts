import { coreEnv, initSentry, parseEnv, type SentryHandle, sentryEnv } from '@pintell/server-kit';
import { z } from 'zod';

/**
 * Sentry starts before anything else is evaluated (main.ts imports this module
 * first), so an error thrown while the rest of the app loads — a bad env, a
 * module that fails to import — is still reported.
 *
 * It reads only its own variables and never throws: an invalid Sentry setting
 * leaves Sentry off and is reported by the full env check in main.ts, which
 * then fails the boot with every problem listed.
 *
 * Errors only by default. Tracing spans for ioredis/postgres need the
 * OpenTelemetry loader hooks (`node --import @sentry/node/preload`), since in
 * ESM those modules are linked before any code runs.
 */
const instrumentEnvSchema = z.object({
  ...sentryEnv.shape,
  NODE_ENV: coreEnv.shape.NODE_ENV,
  RELEASE: coreEnv.shape.RELEASE,
  APP_ENV: z.string().min(1).max(64).optional(),
  // Only to keep the upstream feed's address out of reports; main.ts validates it.
  IFI_BASE_URL: z.string().optional(),
});

function startSentry(): SentryHandle {
  try {
    const env = parseEnv(instrumentEnvSchema);
    return initSentry({
      dsn: env.SENTRY_DSN,
      environment: env.SENTRY_ENVIRONMENT ?? env.APP_ENV ?? env.NODE_ENV,
      release: env.RELEASE,
      tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE,
      upstreamUrl: env.IFI_BASE_URL,
    });
  } catch {
    return { enabled: false, flush: () => Promise.resolve(true) };
  }
}

export const sentry: SentryHandle = startSentry();
