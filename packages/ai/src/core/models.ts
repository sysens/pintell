import type Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';

/**
 * Default Claude model for every task in this package, the deployment's chosen
 * model (Sonnet 5.5). Callers override it per task (extraction, chat tiers,
 * classification, enrichment); no cheaper model is ever chosen here on the
 * caller's behalf — the legacy chat ran on Haiku and its Uzbek came back
 * ungrammatical, a failure no schema can catch.
 */
export const DEFAULT_CLAUDE_MODEL = 'claude-sonnet-5-5';

export type Effort = NonNullable<Anthropic.Beta.BetaOutputConfig['effort']>;

/**
 * A model id as Anthropic's API names it. A version is marketed with a dot
 * (Sonnet 5.5) and an operator writes `claude-sonnet-5.5`, but the API's ids
 * never hold a dot (`claude-sonnet-5-5`), so a dot between two digits is read
 * as that hyphen. On 2026-12-01 the dotted id reached production and stopped
 * the worker's boot until it was retyped.
 */
export function normaliseModelId(id: string): string {
  return id
    .trim()
    .toLowerCase()
    .replace(/(?<=\d)\.(?=\d)/gu, '-');
}

const CLAUDE_MODEL_ID = /^claude-[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * A Claude model id read from configuration: normalised (`normaliseModelId`),
 * then refused unless it has the shape of an Anthropic id, so a typo stops the
 * boot with the variable named instead of failing every call as not found.
 */
export const claudeModelIdSchema = z
  .string()
  .transform(normaliseModelId)
  .pipe(
    z.string().regex(CLAUDE_MODEL_ID, 'must be an Anthropic model id such as claude-sonnet-5-5'),
  );

/**
 * Resolves a model id to the key of a capability or price table.
 *
 * The API answers with the snapshot an alias resolved to
 * (`claude-haiku-4-5-20251001` for `claude-haiku-4-5`), and the legacy exact-key
 * lookup priced every such run at $0. So a dated snapshot suffix is accepted,
 * longest key first. Only a date-shaped suffix is: `claude-opus-5-5` is a
 * different model with different prices, and must never be captured by the
 * shorter `claude-opus-5` key.
 */
export function matchModelKey(model: string, keys: Iterable<string>): string | null {
  let best: string | null = null;
  for (const key of keys) {
    const matches =
      model === key ||
      (model.startsWith(`${key}-`) && SNAPSHOT_SUFFIX.test(model.slice(key.length)));
    if (matches && (best === null || key.length > best.length)) {
      best = key;
    }
  }
  return best;
}

const SNAPSHOT_SUFFIX = /^-\d{8}(?:-v\d+(?::\d+)?)?$/;

/**
 * Models that accept `output_config.effort` and adaptive thinking.
 *
 * A list of what *does* support the knobs, because the opposite failed in
 * production: pointing the legacy model setting at Haiku made every call a 400
 * ("This model does not support the effort parameter"). An unlisted model loses
 * a tuning knob; a model wrongly assumed to support it loses every call.
 */
const MODELS_WITH_EFFORT = [
  'claude-opus-5',
  'claude-opus-5-5',
  'claude-fable-5',
  'claude-fable-5-1',
  'claude-sonnet-5-5',
  'claude-sonnet-5',
  'claude-opus-4-8',
  'claude-opus-4-7',
  'claude-opus-4-6',
  'claude-sonnet-4-6',
] as const;

/**
 * Models whose safety classifiers can decline a request and that accept the
 * server-side `fallbacks` parameter. Sending it to any other model risks a 400
 * for nothing gained.
 */
const MODELS_WITH_REFUSAL_FALLBACK = [
  'claude-opus-5',
  'claude-opus-5-5',
  'claude-sonnet-5-5',
  'claude-fable-5-1',
] as const;

export function supportsEffort(model: string): boolean {
  return matchModelKey(model, MODELS_WITH_EFFORT) !== null;
}

export function supportsAdaptiveThinking(model: string): boolean {
  return supportsEffort(model);
}

export function supportsRefusalFallback(model: string): boolean {
  return matchModelKey(model, MODELS_WITH_REFUSAL_FALLBACK) !== null;
}

/**
 * Beta header for `fallbacks: "default"`. The array form uses a different
 * header, and pairing a header with the other form is a 400.
 */
export const REFUSAL_FALLBACK_BETA = 'server-side-fallback-2026-07-01';

/** Per-task model configuration the worker and API pass in. */
export interface ModelSettings {
  model: string;
  effort: Effort;
  /** Hard cap on thinking plus visible output together. */
  maxTokens: number;
  /**
   * Opt into the server-side refusal fallback (`fallbacks: "default"`), which
   * re-runs a classifier-declined request on Anthropic's recommended fallback
   * model inside the same call. On by default: benign procurement text can trip
   * the classifiers, and a declined extraction is a silent gap. Turn it off only
   * where the platform rejects the parameter (Bedrock, Vertex AI, Foundry, and
   * the Batches API).
   */
  refusalFallback: boolean;
}

export function modelSettings(
  overrides: Partial<ModelSettings> & Pick<ModelSettings, 'maxTokens' | 'effort'>,
): ModelSettings {
  return {
    model: overrides.model ?? DEFAULT_CLAUDE_MODEL,
    effort: overrides.effort,
    maxTokens: overrides.maxTokens,
    refusalFallback: overrides.refusalFallback ?? true,
  };
}
