import { z } from 'zod';

import { DEFAULT_USER_AGENT, RESPONSE_CAPS, resolveConfig } from '../shared/config.js';

const positiveInt = z.number().int().positive();

const aiibConfigSchema = z.object({
  listUrl: z.url(),
  userAgent: z.string().min(1),
  timeoutMs: positiveInt,
  maxResponseBytes: positiveInt,
  batchSize: positiveInt,
});
export type AiibConfig = z.infer<typeof aiibConfigSchema>;

/** AIIB publishes its entire procurement register as one versioned JavaScript file. */
export const DEFAULT_AIIB_CONFIG: AiibConfig = {
  listUrl:
    'https://www.aiib.org/en/opportunities/business/project-procurement/_common/ppo-data-all.js',
  userAgent: DEFAULT_USER_AGENT,
  timeoutMs: 30_000,
  maxResponseBytes: RESPONSE_CAPS.aiibListing,
  batchSize: 100,
};

export function resolveAiibConfig(overrides: Partial<AiibConfig> = {}): AiibConfig {
  return resolveConfig(aiibConfigSchema, DEFAULT_AIIB_CONFIG, overrides);
}
