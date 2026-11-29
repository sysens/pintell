import { GoogleGenAI } from '@google/genai';

import { GEMINI_API_VERSION } from '../core/gemini-api-version.js';
import { GEMINI_SEARCH_MODEL, GeminiSearchProvider } from './gemini-search.js';

export interface CreateGeminiSearchInput {
  apiKey?: string | undefined;
  model?: string | undefined;
}

/**
 * Builds a Google-Search-grounded provider, or null when no key is configured —
 * callers then fall back through `selectSearchProvider`. The SDK client is
 * constructed here so apps do not depend on `@google/genai` directly.
 */
export function createGeminiSearchProvider(
  input: CreateGeminiSearchInput,
): GeminiSearchProvider | null {
  const apiKey = input.apiKey?.trim() ?? '';
  if (apiKey === '') {
    return null;
  }
  return new GeminiSearchProvider(
    new GoogleGenAI({ apiKey, apiVersion: GEMINI_API_VERSION }).models,
    input.model ?? GEMINI_SEARCH_MODEL,
  );
}
