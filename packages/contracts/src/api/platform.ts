import { z } from 'zod';

import { jsonObjectSchema } from '../primitives/json.js';
import { serviceCheckSchema } from './common.js';

/** `GET /v1/health/live` — the process is up; nothing else is checked. */
export const healthLiveSchema = z.object({ status: z.literal('ok') });
export type HealthLive = z.infer<typeof healthLiveSchema>;

export const HEALTH_STATUSES = ['ok', 'degraded', 'down'] as const;
export const healthStatusSchema = z.enum(HEALTH_STATUSES);
export type HealthStatus = z.infer<typeof healthStatusSchema>;

/**
 * `GET /v1/health/ready` — dependencies the request path needs. Answered with
 * HTTP 503 (and the error envelope) when `status` would be `down`, so an
 * orchestrator can route on the status code alone.
 */
export const healthReadySchema = z.object({
  status: healthStatusSchema,
  version: z.string(),
  checks: z.object({
    database: serviceCheckSchema,
    redis: serviceCheckSchema,
    permify: serviceCheckSchema,
  }),
});
export type HealthReady = z.infer<typeof healthReadySchema>;

/**
 * `POST /v1/webhooks/clerk` — the envelope of a Clerk (Svix-signed) event.
 * The signature is verified over the raw body before this is parsed; each
 * handled `type` parses `data` with its own schema in the API.
 */
export const clerkWebhookEventSchema = z.object({
  type: z.string().min(1).max(100),
  object: z.literal('event'),
  data: jsonObjectSchema,
  timestamp: z.number().int().nonnegative().optional(),
});
export type ClerkWebhookEvent = z.infer<typeof clerkWebhookEventSchema>;
