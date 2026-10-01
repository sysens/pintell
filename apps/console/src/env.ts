import { z } from 'zod';

/**
 * Public, per-environment configuration. Next inlines `process.env.NEXT_PUBLIC_*` at build
 * time only where the full name is written out, so each variable is read by name below.
 * A missing or malformed value fails the build instead of shipping a broken console.
 */

/** `ci` is what the CI workflow builds with (.github/workflows/ci.yml). */
export const APP_ENVIRONMENTS = ['development', 'ci', 'staging', 'production'] as const;
export type AppEnvironment = (typeof APP_ENVIRONMENTS)[number];

const httpUrlSchema = z.url({ protocol: /^https?$/ });

const publicEnvSchema = z.object({
  appEnv: z.enum(APP_ENVIRONMENTS).default('development'),
  apiUrl: httpUrlSchema,
  webUrl: httpUrlSchema.optional(),
  clerkPublishableKey: z.string().regex(/^pk_(test|live)_[A-Za-z0-9+/=_-]+$/),
  sentryDsn: httpUrlSchema.optional(),
  /**
   * Object storage (R2, MinIO locally) the browser talks to directly: presigned photo
   * uploads and the expert photos they produce. Empty keeps storage out of the CSP.
   */
  storageOrigins: z.array(httpUrlSchema).default([]),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

/** Build arguments arrive as empty strings when unset; treat those as absent. */
export function blankToUndefined(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === '' ? undefined : trimmed;
}

/** A comma- or space-separated build argument as a list; unset or blank is empty. */
export function listOf(value: string | undefined): string[] {
  return (blankToUndefined(value) ?? '').split(/[\s,]+/).filter((item) => item !== '');
}

export const publicEnv: PublicEnv = publicEnvSchema.parse({
  appEnv: blankToUndefined(process.env.NEXT_PUBLIC_APP_ENV),
  apiUrl: blankToUndefined(process.env.NEXT_PUBLIC_API_URL),
  webUrl: blankToUndefined(process.env.NEXT_PUBLIC_WEB_URL),
  clerkPublishableKey: blankToUndefined(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY),
  sentryDsn: blankToUndefined(process.env.NEXT_PUBLIC_SENTRY_DSN),
  storageOrigins: listOf(process.env.NEXT_PUBLIC_STORAGE_ORIGINS),
});
