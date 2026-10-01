import { z } from 'zod';

import { blankToUndefined, publicEnv } from './env';

/**
 * Runtime configuration read on the server only (route handlers, server components,
 * instrumentation). Parsed on first use rather than at import, so `next build` does not
 * need runtime-only values. `CLERK_SECRET_KEY` is read and validated by Clerk itself.
 */
const serverEnvSchema = z.object({
  /** In-cluster API origin for server-side calls; the public origin otherwise. */
  apiInternalUrl: z.url({ protocol: /^https?$/ }).optional(),
  /** The commit this image was built from, reported by `/api/health` and to Sentry. */
  release: z.string().min(1).default('dev'),
  sentryDsn: z.url({ protocol: /^https?$/ }).optional(),
  sentryEnvironment: z.string().min(1),
  tracesSampleRate: z.coerce.number().min(0).max(1).default(0.1),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | undefined;

export function getServerEnv(): ServerEnv {
  cached ??= serverEnvSchema.parse({
    apiInternalUrl: blankToUndefined(process.env.API_INTERNAL_URL),
    release: blankToUndefined(process.env.RELEASE),
    sentryDsn: blankToUndefined(process.env.SENTRY_DSN) ?? publicEnv.sentryDsn,
    sentryEnvironment: blankToUndefined(process.env.APP_ENV) ?? publicEnv.appEnv,
    tracesSampleRate: blankToUndefined(process.env.SENTRY_TRACES_SAMPLE_RATE),
  });
  return cached;
}

/** Origin for server-side API calls. */
export function serverApiBaseUrl(): string {
  return getServerEnv().apiInternalUrl ?? publicEnv.apiUrl;
}
