import { z } from 'zod';

import { aiCallStatusSchema, aiFeatureSchema } from '../../enums/ai.js';
import { isoDateSchema, isoDateTimeSchema } from '../common.js';

const countSchema = z.number().int().nonnegative();
const usdSchema = z.number().nonnegative();

/** `GET /v1/console/ai-usage?days=` — the window, 1 to 90 days back from now. */
export const aiUsageQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(30),
});
export type AiUsageQuery = z.infer<typeof aiUsageQuerySchema>;

/** Calls, outcomes, tokens and cost of one slice of the window. */
export const aiUsageTotalsSchema = z.object({
  requests: countSchema,
  ok: countSchema,
  failed: countSchema,
  inputTokens: countSchema,
  outputTokens: countSchema,
  costUsd: usdSchema,
  /** Mean wall time of a call, null without calls. */
  averageMs: countSchema.nullable(),
});
export type AiUsageTotals = z.infer<typeof aiUsageTotalsSchema>;

export const aiUsageCallSchema = z.object({
  id: z.uuid(),
  at: isoDateTimeSchema,
  feature: aiFeatureSchema,
  model: z.string(),
  status: aiCallStatusSchema,
  /** Why it failed (`rate_limited`, `server_error`, `max_tokens`…); null when it did not. */
  failure: z.string().nullable(),
  detail: z.string().nullable(),
  inputTokens: countSchema,
  outputTokens: countSchema,
  costUsd: usdSchema,
  durationMs: countSchema,
});
export type AiUsageCall = z.infer<typeof aiUsageCallSchema>;

/**
 * `GET /v1/console/ai-usage` — every model call the API and the workers made in
 * the window (`ai_calls`): how many, how many failed and why, what they read
 * and wrote, what they cost, by feature, model and day, and the latest calls.
 */
export const aiUsageSchema = z.object({
  checkedAt: isoDateTimeSchema,
  windowDays: z.number().int().min(1).max(90),
  /** How this deployment reaches Claude, and the gateway's host when through one. */
  route: z.enum(['gateway', 'anthropic', 'none']),
  gateway: z.string().nullable(),
  /** Automatic extraction and its ceilings; spend is public extraction's, summaries included. */
  extraction: z.object({
    automatic: z.boolean(),
    dailyCapUsd: usdSchema,
    monthlyCapUsd: usdSchema,
    spentTodayUsd: usdSchema,
    spentMonthUsd: usdSchema,
  }),
  totals: aiUsageTotalsSchema,
  byFeature: z.array(aiUsageTotalsSchema.extend({ feature: aiFeatureSchema })),
  byModel: z.array(aiUsageTotalsSchema.extend({ model: z.string() })),
  /** Newest day first; days without calls are left out. */
  byDay: z.array(aiUsageTotalsSchema.extend({ day: isoDateSchema })),
  failures: z.array(z.object({ reason: z.string(), count: countSchema })),
  recent: z.array(aiUsageCallSchema),
});
export type AiUsage = z.infer<typeof aiUsageSchema>;
