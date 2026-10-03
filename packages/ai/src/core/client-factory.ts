import { type ClaudeClient, createClaudeClientFromOptions } from './claude-client.js';
import { createGatewayClaudeClient } from './gateway/gateway-client.js';

/** Where Claude is reached: Anthropic's own API, or an OpenAI-compatible gateway serving it. */
export interface ClaudeAccess {
  /** `ANTHROPIC_API_KEY`. */
  readonly anthropicApiKey?: string | undefined;
  /** `LLM_GATEWAY_URL` and `LLM_GATEWAY_API_KEY`; both, or the gateway is off. */
  readonly gatewayUrl?: string | undefined;
  readonly gatewayApiKey?: string | undefined;
  readonly timeoutMs?: number;
  readonly maxRetries?: number;
}

/** Which way a deployment reaches Claude, for wiring decisions that depend on it. */
export type ClaudeRoute = 'gateway' | 'anthropic' | 'none';

export function claudeRoute(access: ClaudeAccess): ClaudeRoute {
  if (access.gatewayUrl !== undefined && access.gatewayApiKey !== undefined) {
    return 'gateway';
  }
  return access.anthropicApiKey === undefined ? 'none' : 'anthropic';
}

/**
 * The deployment's Claude client: through the gateway when one is configured
 * (it takes precedence, so a stale Anthropic key cannot bill twice), else
 * Anthropic's API, else none — every caller already runs without a model.
 */
export function createConfiguredClaudeClient(access: ClaudeAccess): ClaudeClient | null {
  const tuning = {
    ...(access.timeoutMs === undefined ? {} : { timeoutMs: access.timeoutMs }),
    ...(access.maxRetries === undefined ? {} : { maxRetries: access.maxRetries }),
  };
  switch (claudeRoute(access)) {
    case 'gateway':
      return createGatewayClaudeClient({
        baseUrl: access.gatewayUrl ?? '',
        apiKey: access.gatewayApiKey ?? '',
        ...tuning,
      });
    case 'anthropic':
      return createClaudeClientFromOptions({ apiKey: access.anthropicApiKey ?? '', ...tuning });
    case 'none':
      return null;
  }
}
