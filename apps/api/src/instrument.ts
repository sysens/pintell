import { coreEnv, initSentry, parseEnv, type SentryHandle, sentryEnv } from '@pintell/server-kit';
import { addIntegration, nestIntegration } from '@sentry/nestjs';
import { z } from 'zod';

/**
 * Starts Sentry before anything it instruments is loaded (main.ts imports the rest
 * of the app only after this module has run). The privacy settings — no request
 * bodies, cookies, auth headers or model inputs — live in @pintell/server-kit and
 * are shared with the worker; the Nest integration adds route-level spans.
 */
function startSentry(): SentryHandle {
  // IFI_BASE_URL only keeps the upstream feed's address out of reports; main.ts validates it.
  const env = parseEnv(
    z.object({ ...coreEnv.shape, ...sentryEnv.shape, IFI_BASE_URL: z.string().optional() }),
  );
  const handle = initSentry({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
    release: env.RELEASE,
    tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE,
    upstreamUrl: env.IFI_BASE_URL,
  });
  if (handle.enabled) {
    addIntegration(nestIntegration());
  }
  return handle;
}

export const sentry = startSentry();
