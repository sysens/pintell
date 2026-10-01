import { z } from 'zod';

import {
  APP_ENVIRONMENTS,
  httpUrlSchema,
  optional,
  originUrlSchema,
  publishableKeySchema,
} from './shared';

/**
 * Public configuration, inlined into the browser bundle at build time. Every
 * variable is read by its literal name: Next.js replaces `process.env.NEXT_PUBLIC_X`
 * only where it appears verbatim. Nothing secret may ever be added here.
 */
const clientEnvSchema = z.object({
  NEXT_PUBLIC_APP_ENV: z.enum(APP_ENVIRONMENTS).default('development'),
  /** Canonical origin of this site: metadata, sitemap, hreflang alternates. */
  NEXT_PUBLIC_SITE_URL: originUrlSchema.default('http://localhost:3000'),
  /** Origin of the Pintell API as the browser reaches it. */
  NEXT_PUBLIC_API_URL: originUrlSchema,
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: publishableKeySchema,
  /** Browser error reporting; Sentry stays off when empty. */
  NEXT_PUBLIC_SENTRY_DSN: optional(httpUrlSchema),
  /** Product analytics; PostHog stays off when empty. */
  NEXT_PUBLIC_POSTHOG_KEY: optional(z.string().min(1)),
  NEXT_PUBLIC_POSTHOG_HOST: optional(originUrlSchema).transform(
    (value) => value ?? 'https://eu.i.posthog.com',
  ),
  /** Object storage (R2) origin of presigned uploads and document downloads; the CSP allows it. */
  NEXT_PUBLIC_STORAGE_ORIGIN: optional(originUrlSchema),
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;

export const clientEnv: ClientEnv = clientEnvSchema.parse({
  NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
  NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
  NEXT_PUBLIC_STORAGE_ORIGIN: process.env.NEXT_PUBLIC_STORAGE_ORIGIN,
});
