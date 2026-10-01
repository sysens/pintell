import 'server-only';

import { z } from 'zod';

import { clientEnv } from './client';
import { httpUrlSchema, optional, originUrlSchema } from './shared';

/**
 * Server-only configuration, read at request time from the container
 * environment (never inlined into a bundle). Parsed once, on first use, so a
 * build without runtime secrets still succeeds and a misconfigured container
 * fails on its first request with the name of the missing variable.
 */
const serverEnvSchema = z.object({
  /** In-cluster address of the API (`http://pintell-api:4000`); falls back to the public URL. */
  API_INTERNAL_URL: optional(originUrlSchema),
  /** Read by Clerk itself; validated here so a missing key is reported clearly. */
  CLERK_SECRET_KEY: z.string().regex(/^sk_(test|live)_/, 'Expected a Clerk secret key'),
  /** Server-side error reporting; defaults to the browser DSN, off when both are empty. */
  SENTRY_DSN: optional(httpUrlSchema),
  /** Public contact address shown on the pricing, about, legal and waiting-room pages. */
  CONTACT_EMAIL: optional(z.email()),
});

export type ServerEnv = z.infer<typeof serverEnvSchema> & { apiBaseUrl: string };

let cached: ServerEnv | null = null;

export function serverEnv(): ServerEnv {
  if (cached === null) {
    const parsed = serverEnvSchema.parse({
      API_INTERNAL_URL: process.env.API_INTERNAL_URL,
      CLERK_SECRET_KEY: process.env.CLERK_SECRET_KEY,
      SENTRY_DSN: process.env.SENTRY_DSN,
      CONTACT_EMAIL: process.env.CONTACT_EMAIL,
    });
    cached = { ...parsed, apiBaseUrl: parsed.API_INTERNAL_URL ?? clientEnv.NEXT_PUBLIC_API_URL };
  }
  return cached;
}
