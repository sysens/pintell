import { type ClaudeClient, createClaudeClientFromOptions } from './claude-client.js';

/** How a deployment reaches Claude: Anthropic's API, with its key. */
export interface ClaudeAccess {
  /** `ANTHROPIC_API_KEY`. */
  readonly anthropicApiKey?: string | undefined;
  readonly timeoutMs?: number;
  readonly maxRetries?: number;
}

/**
 * The deployment's Claude client: Anthropic's API when a key is configured,
 * else none — every caller already runs without a model.
 */
export function createConfiguredClaudeClient(access: ClaudeAccess): ClaudeClient | null {
  if (access.anthropicApiKey === undefined) {
    return null;
  }
  return createClaudeClientFromOptions({
    apiKey: access.anthropicApiKey,
    ...(access.timeoutMs === undefined ? {} : { timeoutMs: access.timeoutMs }),
    ...(access.maxRetries === undefined ? {} : { maxRetries: access.maxRetries }),
  });
}
