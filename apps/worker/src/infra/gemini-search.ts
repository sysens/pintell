import type { AiFailureReason } from '@pintell/ai';
import {
  GEMINI_SEARCH_MODEL,
  type SearchAnswerRequest,
  type SearchAnswerResult,
  type SearchProvider,
} from '@pintell/ai/enrichment';
import { ensureError } from '@pintell/contracts';
import { z } from 'zod';

/**
 * Gemini with Google Search grounding over the public REST endpoint.
 *
 * `@pintell/ai` ships `GeminiSearchProvider`, but it wraps the `@google/genai`
 * SDK, which is a dependency of that package only and cannot be constructed
 * from the worker without adding the SDK here. This provider sends the same
 * request (system instruction, one user turn, the `google_search` tool) and
 * reports failures with the same reasons, so the enrichment parsers downstream
 * cannot tell the two apart. The host is fixed and trusted, so plain `fetch`
 * with a timeout is used rather than the SSRF-safe fetcher.
 */

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_TIMEOUT_MS = 60_000;

const responseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({ parts: z.array(z.object({ text: z.string().optional() })).optional() })
          .optional(),
      }),
    )
    .optional(),
  modelVersion: z.string().optional(),
});

export type FetchJson = (url: string, init: RequestInit) => Promise<Response>;

/** The reason an HTTP status stands for, mirroring `classifyGeminiError` in @pintell/ai. */
export function reasonForStatus(status: number): AiFailureReason {
  switch (status) {
    case 429:
      return 'rate_limited';
    case 401:
      return 'authentication';
    case 403:
      return 'permission_denied';
    case 404:
      return 'not_found';
    case 408:
    case 504:
      return 'timeout';
    case 503:
      return 'overloaded';
    default:
      return status >= 500 ? 'server_error' : 'bad_request';
  }
}

export class GeminiRestSearchProvider implements SearchProvider {
  readonly name = 'gemini' as const;

  constructor(
    private readonly apiKey: string,
    private readonly fetchJson: FetchJson = (url, init) => fetch(url, init),
    private readonly model: string = GEMINI_SEARCH_MODEL,
    private readonly timeoutMs: number = DEFAULT_TIMEOUT_MS,
  ) {}

  async searchAnswer(request: SearchAnswerRequest): Promise<SearchAnswerResult> {
    const deadline = AbortSignal.timeout(this.timeoutMs);
    const signal =
      request.signal === undefined ? deadline : AbortSignal.any([request.signal, deadline]);
    let response: Response;
    try {
      response = await this.fetchJson(`${ENDPOINT}/${this.model}:generateContent`, {
        method: 'POST',
        // The key travels in a header, never in the URL, so no error message can quote it.
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: request.system }] },
          contents: [{ role: 'user', parts: [{ text: request.prompt }] }],
          tools: [{ google_search: {} }],
        }),
        signal,
      });
    } catch (caught) {
      const error = ensureError(caught);
      return this.#failure(transportReason(error), error.message);
    }
    if (!response.ok) {
      return this.#failure(reasonForStatus(response.status), `Gemini answered ${response.status}`);
    }
    const parsed = responseSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) {
      return this.#failure('invalid_output', 'Gemini reply did not match the expected shape');
    }
    // A blocked prompt or a safety stop carries no text: an empty answer, the
    // same "declined" the other providers report for a refusal.
    const text = (parsed.data.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? '')
      .join('')
      .trim();
    return {
      ok: true,
      provider: this.name,
      text,
      model: parsed.data.modelVersion ?? this.model,
      webSearchRequests: 0,
      costUsd: 0,
    };
  }

  #failure(reason: AiFailureReason, message: string): SearchAnswerResult {
    return { ok: false, provider: this.name, reason, message: message.slice(0, 500) };
  }
}

function transportReason(error: Error): AiFailureReason {
  if (error.name === 'TimeoutError') {
    return 'timeout';
  }
  return error.name === 'AbortError' ? 'aborted' : 'connection';
}
