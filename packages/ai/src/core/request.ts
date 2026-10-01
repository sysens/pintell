import type Anthropic from '@anthropic-ai/sdk';

import type { ClaudeRequest } from './claude-client.js';
import {
  type ModelSettings,
  REFUSAL_FALLBACK_BETA,
  supportsAdaptiveThinking,
  supportsEffort,
  supportsRefusalFallback,
} from './models.js';
import type { StructuredSchema } from './structured-schema.js';

export interface RequestParts {
  settings: ModelSettings;
  /**
   * The frozen system prompt. It is sent with a cache breakpoint, so it must be
   * a constant: one interpolated byte (a date, an id, a role list) would make
   * every request write a new cache entry and read none. Anything per-request
   * belongs in `messages`.
   */
  system: string;
  messages: Anthropic.Beta.BetaMessageParam[];
  /** JSON-schema output format; omitted for prose answers and web search (citations are incompatible). */
  format?: StructuredSchema;
  tools?: Anthropic.Beta.BetaToolUnion[];
}

/**
 * Assembles one request with the per-model knobs set only where the model
 * accepts them: effort and adaptive thinking on the models that support them,
 * the refusal fallback where the classifiers exist. No sampling parameters and
 * no assistant prefill — current models reject both.
 */
export function buildClaudeRequest(parts: RequestParts): ClaudeRequest {
  const { model, effort, maxTokens, refusalFallback } = parts.settings;
  const request: ClaudeRequest = {
    model,
    max_tokens: maxTokens,
    system: [{ type: 'text', text: parts.system, cache_control: { type: 'ephemeral' } }],
    messages: parts.messages,
  };
  if (supportsAdaptiveThinking(model)) {
    request.thinking = { type: 'adaptive' };
  }
  const outputConfig: Anthropic.Beta.BetaOutputConfig = {};
  if (supportsEffort(model)) {
    outputConfig.effort = effort;
  }
  if (parts.format !== undefined) {
    outputConfig.format = { type: 'json_schema', schema: parts.format };
  }
  if (outputConfig.effort !== undefined || outputConfig.format !== undefined) {
    request.output_config = outputConfig;
  }
  if (parts.tools !== undefined && parts.tools.length > 0) {
    request.tools = parts.tools;
  }
  if (refusalFallback && supportsRefusalFallback(model)) {
    request.fallbacks = 'default';
    request.betas = [REFUSAL_FALLBACK_BETA];
  }
  return request;
}

/** One user turn of plain text. */
export function userText(text: string): Anthropic.Beta.BetaMessageParam {
  return { role: 'user', content: text };
}
