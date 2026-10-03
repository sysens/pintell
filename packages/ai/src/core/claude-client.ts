import Anthropic from '@anthropic-ai/sdk';
import { type AiFeature, ensureError } from '@pintell/contracts';

/**
 * One Messages API request. The beta surface is used throughout because the
 * server-side refusal fallback (`fallbacks`) only exists there; a request that
 * does not opt into any beta is an ordinary request on the same endpoint.
 * The non-streaming shape doubles as a Message Batches entry's `params`; the
 * client streams it regardless.
 */
export type ClaudeRequest = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

/** The parts of a response this package reads. SDK types, narrowed rather than redefined. */
export type ClaudeMessage = Pick<
  Anthropic.Beta.BetaMessage,
  'content' | 'model' | 'stop_reason' | 'stop_details' | 'usage'
>;

export interface ClaudeSendOptions {
  /** Called with each visible text delta as it streams. */
  onText?: (delta: string) => void;
  /** Cancels the request (the SSE client went away, the job was cancelled). */
  signal?: AbortSignal;
  /** What the call is for, as the AI usage log records it (see call-recorder.ts). */
  feature?: AiFeature;
}

/**
 * The seam between this package and the network. Production wraps the SDK
 * (`createClaudeClient`); tests hand in a scripted double, so no test needs a
 * key or a socket. Implementations throw the SDK's typed errors on transport
 * failure; `callClaude` turns those into data.
 */
export interface ClaudeClient {
  send(request: ClaudeRequest, options?: ClaudeSendOptions): Promise<ClaudeMessage>;
}

/** Raised when an `onText` listener throws; the stream is aborted first. */
export class TextListenerError extends Error {
  constructor(cause: Error) {
    super(`A streaming text listener failed: ${cause.message}`, { cause });
    this.name = 'TextListenerError';
  }
}

/**
 * The production client. Every request is streamed, even when nobody listens
 * to the deltas: extraction answers run to thousands of tokens, and a
 * non-streamed request that long risks the SDK's HTTP timeout. `finalMessage()`
 * assembles the complete message whatever happened on the way.
 */
export function createClaudeClient(sdk: Anthropic): ClaudeClient {
  return {
    async send(request, options = {}) {
      const stream = sdk.beta.messages.stream(
        request,
        options.signal === undefined ? undefined : { signal: options.signal },
      );
      const listener: { failure: Error | null } = { failure: null };
      const { onText } = options;
      if (onText !== undefined) {
        stream.on('text', (delta) => {
          if (listener.failure !== null) {
            return;
          }
          try {
            onText(delta);
          } catch (error) {
            // A failing consumer means nobody can use the rest of the answer, so
            // stop paying for it rather than streaming into the void.
            listener.failure = ensureError(error);
            stream.abort();
          }
        });
      }
      try {
        return await stream.finalMessage();
      } catch (error) {
        if (listener.failure !== null) {
          throw new TextListenerError(listener.failure);
        }
        throw error;
      }
    },
  };
}

export interface ClaudeClientOptions {
  apiKey: string;
  /** Per-request timeout. Extraction over a whole document can take minutes. */
  timeoutMs?: number;
  /** SDK-level retries for 429/5xx/connection errors, with backoff. */
  maxRetries?: number;
}

/** Convenience factory for the worker and the API. */
export function createClaudeClientFromOptions(options: ClaudeClientOptions): ClaudeClient {
  return createClaudeClient(
    new Anthropic({
      apiKey: options.apiKey,
      timeout: options.timeoutMs ?? 600_000,
      maxRetries: options.maxRetries ?? 2,
    }),
  );
}
