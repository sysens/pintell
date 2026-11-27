import { z } from 'zod';

import { localeSchema } from '../enums/platform.js';

/** Longest value each field of the contact form may carry; the form enforces the same. */
export const CONTACT_REQUEST_LIMITS = { name: 120, email: 254, message: 2000 } as const;

/**
 * `POST /v1/contact-requests` — what a visitor leaves on the closed site's
 * welcome page: who they are, how to reach them and, if they wish, what they
 * are after. Public and unauthenticated, so every field is capped.
 *
 * `website` is a honeypot: the form hides it from people, so a value in it
 * marks an automated submission, which the API accepts and drops.
 */
export const contactRequestBodySchema = z.object({
  name: z.string().trim().min(1).max(CONTACT_REQUEST_LIMITS.name),
  email: z.email().max(CONTACT_REQUEST_LIMITS.email),
  message: z.string().trim().max(CONTACT_REQUEST_LIMITS.message).default(''),
  /** The language the visitor read the page in, so the reply can use it. */
  locale: localeSchema,
  website: z.string().max(200).optional(),
});
export type ContactRequestBody = z.infer<typeof contactRequestBodySchema>;
