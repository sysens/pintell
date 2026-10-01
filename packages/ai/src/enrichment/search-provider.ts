import type { AiFailure } from '../core/failure.js';

export const SEARCH_PROVIDERS = ['gemini', 'anthropic'] as const;
export type SearchProviderName = (typeof SEARCH_PROVIDERS)[number];
export type SearchPreference = 'auto' | SearchProviderName;

export interface SearchAnswerRequest {
  system: string;
  prompt: string;
  /** Upper bound on web searches the model may run for this one answer. */
  maxSearches: number;
  signal?: AbortSignal;
}

export type SearchAnswerResult =
  | {
      ok: true;
      provider: SearchProviderName;
      /** The model's plain-text answer; empty when it declined. */
      text: string;
      model: string;
      webSearchRequests: number;
      costUsd: number;
    }
  | ({ ok: false; provider: SearchProviderName } & AiFailure);

/**
 * "Search the web, then answer from what was found" — offered by Gemini with
 * Google Search grounding and by Claude's server-side web search tool. Callers
 * ask for labelled plain lines rather than JSON (web-search citations cannot be
 * combined with structured outputs), so the parsers downstream never know
 * which model replied, and both are held to the same validation.
 */
export interface SearchProvider {
  readonly name: SearchProviderName;
  searchAnswer(request: SearchAnswerRequest): Promise<SearchAnswerResult>;
}

/**
 * Which provider serves enrichment, or null when none can.
 *
 * `auto` means "Gemini or nothing" and never falls back to Claude: the legacy
 * fallback made a fifteen-minute enrichment cycle start billing web searches
 * the moment an Anthropic key appeared for the compliance work. Paying for
 * search is a decision worth typing out. An explicit choice is honoured even
 * when that provider is not configured, so nobody gets a provider they did not
 * ask for.
 */
export function selectSearchProvider(
  preference: SearchPreference,
  configured: { gemini: SearchProvider | null; anthropic: SearchProvider | null },
): SearchProvider | null {
  switch (preference) {
    case 'auto':
    case 'gemini':
      return configured.gemini;
    case 'anthropic':
      return configured.anthropic;
  }
}
