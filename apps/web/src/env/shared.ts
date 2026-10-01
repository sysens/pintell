import { z } from 'zod';

/**
 * Deployment stage; decides the Sentry environment and whether search engines
 * may index the site. `ci` is what the CI workflow builds with.
 */
export const APP_ENVIRONMENTS = ['development', 'ci', 'staging', 'production'] as const;
export type AppEnvironment = (typeof APP_ENVIRONMENTS)[number];

/**
 * An optional value from the environment: unset and blank are the same thing
 * (Docker build arguments arrive as empty strings when not provided).
 */
export function optional<Schema extends z.ZodType<string, string>>(schema: Schema) {
  return z
    .string()
    .optional()
    .transform((value) => {
      const trimmed = value?.trim();
      return trimmed === undefined || trimmed === '' ? undefined : trimmed;
    })
    .pipe(schema.optional());
}

/** An absolute http(s) URL; unlike `z.httpUrl()` it accepts `localhost` and in-cluster host names. */
export const httpUrlSchema = z.url({ protocol: /^https?$/ });

/** An absolute http(s) URL without a trailing slash, so paths can be appended safely. */
export const originUrlSchema = httpUrlSchema.transform((value) => value.replace(/\/+$/, ''));

/** Clerk publishable keys are `pk_test_…` or `pk_live_…` followed by base64. */
export const publishableKeySchema = z
  .string()
  .regex(/^pk_(test|live)_[A-Za-z0-9+/=_-]+$/, 'Expected a Clerk publishable key');

/**
 * The Clerk Frontend API host encoded in a publishable key: the base64 part
 * decodes to `<host>$`. The CSP allows exactly this host for Clerk's scripts
 * and API calls. Returns null for a key that does not decode to a host name.
 */
export function clerkFrontendApiHost(publishableKey: string): string | null {
  const encoded = publishableKey.replace(/^pk_(test|live)_/, '');
  let decoded: string;
  try {
    decoded = atob(encoded);
  } catch {
    return null;
  }
  const host = decoded.replace(/\$$/, '');
  return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host) ? host : null;
}

/** The origin a Sentry DSN reports to (`https://o1.ingest.de.sentry.io`), for `connect-src`. */
export function sentryIngestOrigin(dsn: string | undefined): string | null {
  if (dsn === undefined) {
    return null;
  }
  try {
    return new URL(dsn).origin;
  } catch {
    return null;
  }
}
