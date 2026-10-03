import type Anthropic from '@anthropic-ai/sdk';
import { ensureError } from '@pintell/contracts';

import { classifySdkError, describeCall, messageText } from '../core/claude-call.js';
import type { ClaudeClient, ClaudeMessage } from '../core/claude-client.js';
import { DEFAULT_CLAUDE_MODEL, type ModelSettings } from '../core/models.js';
import { buildClaudeRequest, userText } from '../core/request.js';
import type { SearchAnswerRequest, SearchAnswerResult, SearchProvider } from './search-provider.js';

/** Web search is billed per search on top of tokens ($10 per 1,000). */
export const WEB_SEARCH_USD_PER_REQUEST = 0.01;

/** A long server-tool turn can pause; it is resumed at most this many times. */
export const MAX_PAUSE_CONTINUATIONS = 3;

export const CLAUDE_SEARCH_DEFAULTS: ModelSettings = {
  model: DEFAULT_CLAUDE_MODEL,
  effort: 'low',
  maxTokens: 4_000,
  refusalFallback: true,
};

/**
 * Claude with the server-side web search tool. Only used when a deployment
 * asks for it explicitly (`selectSearchProvider`).
 */
export class ClaudeSearchProvider implements SearchProvider {
  readonly name = 'anthropic' as const;
  private readonly settings: ModelSettings;

  constructor(
    private readonly client: ClaudeClient,
    settings: Partial<ModelSettings> = {},
  ) {
    this.settings = { ...CLAUDE_SEARCH_DEFAULTS, ...settings };
  }

  async searchAnswer(request: SearchAnswerRequest): Promise<SearchAnswerResult> {
    const messages: Anthropic.Beta.BetaMessageParam[] = [userText(request.prompt)];
    let costUsd = 0;
    let searches = 0;
    for (let turn = 0; turn <= MAX_PAUSE_CONTINUATIONS; turn += 1) {
      let message: ClaudeMessage;
      try {
        message = await this.client.send(
          buildClaudeRequest({
            settings: this.settings,
            system: request.system,
            messages,
            tools: [
              { type: 'web_search_20260209', name: 'web_search', max_uses: request.maxSearches },
            ],
          }),
          request.signal === undefined
            ? { feature: 'search' }
            : { feature: 'search', signal: request.signal },
        );
      } catch (caught) {
        const error = ensureError(caught);
        const reason = classifySdkError(error);
        if (reason === null) {
          throw error;
        }
        return { ok: false, provider: this.name, reason, message: error.message.slice(0, 500) };
      }
      const used = message.usage.server_tool_use?.web_search_requests ?? 0;
      searches += used;
      costUsd += describeCall(message, '', 0).costUsd + used * WEB_SEARCH_USD_PER_REQUEST;
      const settled = {
        provider: this.name,
        model: message.model,
        webSearchRequests: searches,
        costUsd: round(costUsd),
      };
      switch (message.stop_reason) {
        case 'pause_turn':
          // Resume by sending the paused turn back; the server continues it.
          messages.push({ role: 'assistant', content: message.content });
          continue;
        case 'refusal':
          // A decline is an answer — an empty one — not a failure to retry.
          return { ok: true, ...settled, text: '' };
        case 'max_tokens':
          return {
            ok: false,
            provider: this.name,
            reason: 'max_tokens',
            message: 'The answer was cut off.',
          };
        case 'model_context_window_exceeded':
          return {
            ok: false,
            provider: this.name,
            reason: 'context_window_exceeded',
            message: 'The search results exceeded the context window.',
          };
        case 'end_turn':
        case 'stop_sequence':
        case 'tool_use':
        case 'compaction':
        case null:
          // Search results arrive as their own blocks; only the model's text is the answer.
          return { ok: true, ...settled, text: messageText(message).trim() };
      }
    }
    return {
      ok: false,
      provider: this.name,
      reason: 'paused',
      message: 'The search turn kept pausing.',
    };
  }
}

function round(usd: number): number {
  return Math.round(usd * 1_000_000) / 1_000_000;
}
