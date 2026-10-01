import {
  ApiError,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';
import { ensureError } from '@pintell/contracts';

import type { AiFailureReason } from '../core/failure.js';
import type { SearchAnswerRequest, SearchAnswerResult, SearchProvider } from './search-provider.js';

/** The legacy deployment's model; its free tier bundles the grounding search. */
export const GEMINI_SEARCH_MODEL = 'gemini-2.5-flash';

/**
 * The part of `@google/genai` this provider uses. `new GoogleGenAI({ apiKey }).models`
 * satisfies it; tests hand in a scripted double.
 */
export interface GeminiContentClient {
  generateContent(params: GenerateContentParameters): Promise<GenerateContentResponse>;
}

/**
 * Gemini with Google Search grounding. Grounding is the whole point: without
 * the tool it answers about a named company or person from memory, which is
 * exactly the guessing the enrichment prompts forbid.
 */
export class GeminiSearchProvider implements SearchProvider {
  readonly name = 'gemini' as const;

  constructor(
    private readonly client: GeminiContentClient,
    private readonly model = GEMINI_SEARCH_MODEL,
  ) {}

  async searchAnswer(request: SearchAnswerRequest): Promise<SearchAnswerResult> {
    let response: GenerateContentResponse;
    try {
      response = await this.client.generateContent({
        model: this.model,
        contents: request.prompt,
        config: {
          systemInstruction: request.system,
          tools: [{ googleSearch: {} }],
          ...(request.signal === undefined ? {} : { abortSignal: request.signal }),
        },
      });
    } catch (caught) {
      const error = ensureError(caught);
      const reason = classifyGeminiError(error);
      if (reason === null) {
        throw error;
      }
      return { ok: false, provider: this.name, reason, message: error.message.slice(0, 500) };
    }
    // A blocked prompt or a safety stop carries no text: an empty answer, the
    // same "declined" the Claude provider reports for a refusal.
    return {
      ok: true,
      provider: this.name,
      text: (response.text ?? '').trim(),
      model: response.modelVersion ?? this.model,
      // Grounded searches are not itemised per request by this API.
      webSearchRequests: 0,
      costUsd: 0,
    };
  }
}

/**
 * Maps a Gemini SDK failure to a reason. The SDK throws `ApiError` for HTTP
 * failures and lets fetch's own errors through (`TypeError: fetch failed`, an
 * `AbortError`); anything else is a programmer error and propagates.
 */
export function classifyGeminiError(error: Error): AiFailureReason | null {
  if (error instanceof ApiError) {
    if (error.status === 429) {
      return 'rate_limited';
    }
    if (error.status === 401) {
      return 'authentication';
    }
    if (error.status === 403) {
      return 'permission_denied';
    }
    if (error.status === 404) {
      return 'not_found';
    }
    if (error.status === 408 || error.status === 504) {
      return 'timeout';
    }
    if (error.status === 503) {
      return 'overloaded';
    }
    return error.status >= 500 ? 'server_error' : 'bad_request';
  }
  if (error.name === 'AbortError') {
    return 'aborted';
  }
  if (error.name === 'TimeoutError') {
    return 'timeout';
  }
  if (error instanceof TypeError && error.message.toLowerCase().includes('fetch failed')) {
    return 'connection';
  }
  return null;
}
