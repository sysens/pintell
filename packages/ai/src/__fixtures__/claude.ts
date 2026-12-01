import type Anthropic from '@anthropic-ai/sdk';

import type {
  ClaudeClient,
  ClaudeMessage,
  ClaudeRequest,
  ClaudeSendOptions,
} from '../core/claude-client.js';

export interface UsageCounts {
  input?: number;
  output?: number;
  cacheRead?: number;
  cacheWrite?: number;
  iterations?: Anthropic.Beta.BetaUsage['iterations'];
}

export function usage(counts: UsageCounts = {}): Anthropic.Beta.BetaUsage {
  return {
    cache_creation: null,
    cache_creation_input_tokens: counts.cacheWrite ?? 0,
    cache_read_input_tokens: counts.cacheRead ?? 0,
    fallback_credit: null,
    inference_geo: null,
    input_tokens: counts.input ?? 1000,
    iterations: counts.iterations ?? null,
    output_tokens: counts.output ?? 200,
    output_tokens_details: null,
    server_tool_use: null,
    service_tier: 'standard',
    speed: null,
  };
}

export interface MessageOptions extends UsageCounts {
  model?: string;
  stopReason?: ClaudeMessage['stop_reason'];
  stopDetails?: ClaudeMessage['stop_details'];
  content?: Anthropic.Beta.BetaContentBlock[];
}

export function textBlock(text: string): Anthropic.Beta.BetaTextBlock {
  return { type: 'text', text, citations: null };
}

/** A complete response carrying `text` as its one text block. */
export function message(text: string | null, options: MessageOptions = {}): ClaudeMessage {
  return {
    content: options.content ?? (text === null ? [] : [textBlock(text)]),
    model: options.model ?? 'claude-opus-5',
    stop_reason: options.stopReason ?? 'end_turn',
    stop_details: options.stopDetails ?? null,
    usage: usage(options),
  };
}

export function jsonMessage(payload: object, options: MessageOptions = {}): ClaudeMessage {
  return message(JSON.stringify(payload), options);
}

export function refusal(): ClaudeMessage {
  return message(null, {
    stopReason: 'refusal',
    stopDetails: {
      type: 'refusal',
      category: 'cyber',
      explanation: null,
      fallback_credit_token: null,
      fallback_has_prefill_claim: null,
      recommended_model: null,
    },
    input: 0,
    output: 0,
  });
}

/** The plain text of one turn of a request (the last by default). */
export function turnText(request: ClaudeRequest, index = -1): string {
  const content = request.messages.at(index)?.content;
  if (typeof content !== 'string') {
    throw new Error('The turn is not plain text');
  }
  return content;
}

type ScriptEntry = ClaudeMessage | Error;

/**
 * A scripted stand-in for the SDK. Records every request, streams each text
 * block to `onText` in small chunks (so streaming consumers see real chunk
 * boundaries), and fails loudly when asked for more answers than scripted —
 * every "no request was spent" assertion relies on that.
 */
export class ScriptedClaude implements ClaudeClient {
  readonly requests: ClaudeRequest[] = [];
  /** The feature each request was sent under, as the usage log would record it. */
  readonly features: ClaudeSendOptions['feature'][] = [];
  private readonly script: ScriptEntry[];

  constructor(
    script: ScriptEntry[],
    private readonly chunkSize = 7,
  ) {
    this.script = [...script];
  }

  send(request: ClaudeRequest, options: ClaudeSendOptions = {}): Promise<ClaudeMessage> {
    this.requests.push(request);
    this.features.push(options.feature);
    const next = this.script.shift();
    if (next === undefined) {
      return Promise.reject(new Error('The code under test made more requests than were scripted'));
    }
    if (next instanceof Error) {
      return Promise.reject(next);
    }
    if (options.onText !== undefined) {
      for (const block of next.content) {
        if (block.type === 'text') {
          for (let at = 0; at < block.text.length; at += this.chunkSize) {
            options.onText(block.text.slice(at, at + this.chunkSize));
          }
        }
      }
    }
    return Promise.resolve(next);
  }

  get calls(): number {
    return this.requests.length;
  }

  /** The request at `index`, failing the test when it does not exist. */
  request(index: number): ClaudeRequest {
    const request = this.requests[index];
    if (request === undefined) {
      throw new Error(`No request #${String(index)} was made`);
    }
    return request;
  }

  /** The text of the last user turn of request `index`. */
  userText(index: number): string {
    return turnText(this.request(index));
  }
}
