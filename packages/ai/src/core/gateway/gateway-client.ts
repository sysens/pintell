import {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  APIUserAbortError,
} from '@anthropic-ai/sdk';
import { ensureError } from '@pintell/contracts';
import { z } from 'zod';

import { type ClaudeClient, type ClaudeMessage, TextListenerError } from '../claude-client.js';
import { type ModelPrice, publishGatewayPrices } from '../cost.js';
import { toGatewayRequest } from './gateway-request.js';
import { GatewayAnswer, GatewayStreamError, parseChunk, sseData } from './gateway-stream.js';

export interface GatewayClientOptions {
  /** The OpenAI-compatible base URL, ending in `/v1` (`https://cleanapis.com/v1`). */
  readonly baseUrl: string;
  readonly apiKey: string;
  /** Per-request timeout. Extraction over a whole document can take minutes. */
  readonly timeoutMs?: number;
  /** Retries of a 429 or a provider failure (5xx) before any answer arrived. */
  readonly maxRetries?: number;
  /** Tests hand in a scripted fetch and a clock that does not wait. */
  readonly fetch?: typeof fetch;
  readonly sleep?: (ms: number) => Promise<void>;
}

const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const MAX_RETRY_DELAY_MS = 60_000;
const PRICE_LIST_TIMEOUT_MS = 10_000;

const errorBodySchema = z.object({
  error: z.object({ message: z.string().nullish(), type: z.string().nullish() }).loose(),
});
const priceListSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      pricing: z
        .object({ input_per_1k: z.number().nullish(), output_per_1k: z.number().nullish() })
        .nullish(),
    }),
  ),
});

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** `Retry-After` when the gateway sent one, else 1 s, 2 s, 4 s … */
function retryDelay(response: Response | null, attempt: number): number {
  const header = Number(response?.headers.get('retry-after') ?? Number.NaN);
  const ms = Number.isFinite(header) && header >= 0 ? header * 1000 : 1000 * 2 ** attempt;
  return Math.min(ms, MAX_RETRY_DELAY_MS);
}

/** The SDK's own error for an HTTP failure, so `callClaude` classifies it as it does Claude's. */
async function httpError(response: Response): Promise<APIError> {
  const text = await response.text().catch(() => '');
  let body: z.infer<typeof errorBodySchema> | undefined;
  try {
    body = errorBodySchema.parse(JSON.parse(text));
  } catch {
    body = undefined;
  }
  const message = body?.error.message ?? (text.slice(0, 300) || `HTTP ${String(response.status)}`);
  return APIError.generate(response.status, body, message, response.headers);
}

function transportError(error: Error, user: AbortSignal | undefined, timeout: AbortSignal): Error {
  if (user?.aborted === true) {
    return new APIUserAbortError();
  }
  if (timeout.aborted) {
    return new APIConnectionTimeoutError();
  }
  return new APIConnectionError({ message: error.message, cause: error });
}

/**
 * A `ClaudeClient` over an OpenAI-compatible gateway that serves Claude models
 * (Clean APIs and the like). Requests are translated (gateway-request.ts),
 * always streamed — a long extraction answer would otherwise outlast the
 * gateway's proxy timeout — and rebuilt into the Messages API shape
 * (gateway-stream.ts). The gateway's price list is read once, so its runs are
 * costed at what it bills.
 */
export function createGatewayClaudeClient(options: GatewayClientOptions): ClaudeClient {
  const base = options.baseUrl.replace(/\/+$/u, '');
  const gateway = new URL(base).hostname;
  const http = options.fetch ?? fetch;
  const sleep = options.sleep ?? wait;
  const timeoutMs = options.timeoutMs ?? 600_000;
  const maxRetries = options.maxRetries ?? 2;
  const headers = {
    authorization: `Bearer ${options.apiKey}`,
    'content-type': 'application/json',
  };
  let prices: Promise<void> | null = null;

  async function loadPrices(): Promise<void> {
    try {
      const response = await http(`${base}/models`, {
        headers,
        signal: AbortSignal.timeout(PRICE_LIST_TIMEOUT_MS),
      });
      if (!response.ok) {
        return;
      }
      const list = priceListSchema.parse(await response.json());
      const published = new Map<string, ModelPrice>();
      for (const model of list.data) {
        const input = model.pricing?.input_per_1k;
        const output = model.pricing?.output_per_1k;
        if (typeof input === 'number' && typeof output === 'number') {
          // Per 1 000 tokens → per million; a gateway without caching bills every token as input.
          const perMillion = { input: input * 1000, output: output * 1000 };
          published.set(`${gateway}/${model.id}`, {
            ...perMillion,
            cacheRead: perMillion.input,
            cacheWrite: perMillion.input,
          });
        }
      }
      publishGatewayPrices(published);
    } catch {
      // Without the list a run is costed at the published Claude rates (cost.ts).
    }
  }

  async function readAnswer(
    response: Response,
    model: string,
    controller: AbortController,
    onText: ((delta: string) => void) | undefined,
  ): Promise<ClaudeMessage> {
    const listener: { failure: Error | null } = { failure: null };
    const answer = new GatewayAnswer(
      onText === undefined
        ? undefined
        : (delta) => {
            try {
              onText(delta);
            } catch (error) {
              listener.failure = ensureError(error);
              throw listener.failure;
            }
          },
    );
    if (response.body === null) {
      throw new APIConnectionError({ message: 'The gateway answered without a body.' });
    }
    try {
      for await (const payload of sseData(response.body)) {
        answer.add(parseChunk(payload));
      }
    } catch (caught) {
      controller.abort();
      if (listener.failure !== null) {
        throw new TextListenerError(listener.failure);
      }
      if (caught instanceof GatewayStreamError) {
        const body = { error: { message: caught.message, type: 'provider_error' } };
        // Headers are required: without them the SDK reports a connection error instead.
        throw APIError.generate(caught.status, body, caught.message, new Headers());
      }
      throw caught;
    }
    return answer.message(model, gateway);
  }

  return {
    async send(request, sendOptions = {}) {
      prices ??= loadPrices();
      await prices;
      const body = JSON.stringify(toGatewayRequest(request));
      for (let attempt = 0; ; attempt += 1) {
        const controller = new AbortController();
        const timeout = AbortSignal.timeout(timeoutMs);
        const signals = [controller.signal, timeout];
        if (sendOptions.signal !== undefined) {
          signals.push(sendOptions.signal);
        }
        let response: Response;
        try {
          response = await http(`${base}/chat/completions`, {
            method: 'POST',
            headers: { ...headers, accept: 'text/event-stream' },
            body,
            signal: AbortSignal.any(signals),
          });
        } catch (caught) {
          const error = transportError(ensureError(caught), sendOptions.signal, timeout);
          // A refused connection is retried; a timeout already waited the whole budget.
          const retryable =
            error instanceof APIConnectionError && !(error instanceof APIConnectionTimeoutError);
          if (retryable && attempt < maxRetries) {
            await sleep(retryDelay(null, attempt));
            continue;
          }
          throw error;
        }
        if (!response.ok) {
          const error = await httpError(response);
          if (RETRYABLE_STATUSES.has(response.status) && attempt < maxRetries) {
            await sleep(retryDelay(response, attempt));
            continue;
          }
          throw error;
        }
        try {
          return await readAnswer(response, request.model, controller, sendOptions.onText);
        } catch (caught) {
          const error = ensureError(caught);
          if (error instanceof APIError || error instanceof TextListenerError) {
            throw error;
          }
          throw transportError(error, sendOptions.signal, timeout);
        }
      }
    },
  };
}
