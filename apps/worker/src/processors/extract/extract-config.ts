import type { ClaudeClient, ModelSettings } from '@pintell/ai';
import { RequirementExtractor } from '@pintell/ai/extraction';
import { type EnvSource, parseEnv } from '@pintell/server-kit';
import { z } from 'zod';

/** `RequirementExtractor | null`: null without ANTHROPIC_API_KEY (L1 still runs). */
export const REQUIREMENT_EXTRACTOR = Symbol('RequirementExtractor');

/**
 * Variables only the extraction processors read (README, "Environment").
 * Parsed when the module is built, so a bad value fails the boot rather than
 * the first paid job.
 */
export const extractEnvSchema = z.object({
  /** Model for L2/L3 and summaries; defaults to `@pintell/ai`'s extraction default. */
  EXTRACTION_MODEL: z
    .string()
    .trim()
    .regex(/^claude-[a-z0-9.-]+$/, 'must be a Claude model id such as claude-opus-5')
    .optional(),
});

export function extractionModelSettings(source?: EnvSource): Partial<ModelSettings> {
  const env = parseEnv(extractEnvSchema, source);
  return env.EXTRACTION_MODEL === undefined ? {} : { model: env.EXTRACTION_MODEL };
}

export function createExtractor(
  client: ClaudeClient | null,
  settings: Partial<ModelSettings>,
): RequirementExtractor | null {
  return client === null ? null : new RequirementExtractor(client, settings);
}
