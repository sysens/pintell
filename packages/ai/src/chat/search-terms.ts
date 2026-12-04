import { z } from 'zod';

import { callClaude } from '../core/claude-call.js';
import type { ClaudeClient, ClaudeRequest } from '../core/claude-client.js';
import { DEFAULT_CLAUDE_MODEL, type ModelSettings } from '../core/models.js';
import { buildClaudeRequest, userText } from '../core/request.js';
import { parseJsonAnswer } from '../core/structured-output.js';
import { toStructuredSchema } from '../core/structured-schema.js';

/**
 * Meaning search without vectors. The passage index is English full text, so
 * a question in Uzbek or Russian, or one worded unlike the notice, matches no
 * passage. Claude turns the question into a few English keyword queries and
 * search accepts a passage that matches any one of them. Asked only when the
 * question has no embedding.
 */
export const SEARCH_TERMS_SETTINGS: ModelSettings = {
  model: DEFAULT_CLAUDE_MODEL,
  effort: 'low',
  maxTokens: 2_000,
  refusalFallback: true,
};
export const SEARCH_TERMS_PROMPT_VERSION = 'search-terms-1';
export const MAX_SEARCH_TERMS = 4;
const MAX_TERM_CHARS = 80;

const SYSTEM = `You turn a reader's question about development-bank tenders (World Bank, ADB, EBRD, AIIB, IsDB and others) into keyword queries for an English full-text index of tender notices and their documents. The question may be in Uzbek, Russian, English or another language.

Return up to ${String(MAX_SEARCH_TERMS)} queries. Each query is one to four English words that should all appear in a passage answering the question, worded as a tender notice would word it (for example "minimum qualifications", "bid security", "joint venture", "evaluation criteria", "submission deadline"). Put likely synonyms in separate queries. Keep names, reference numbers and acronyms as the reader wrote them. Leave out question words, filler words, quotes and search operators.

When the question has nothing to search for, such as a greeting or thanks, return an empty list.`;

const termsSchema = z.object({ queries: z.array(z.string()) });
const TERMS_FORMAT = toStructuredSchema(termsSchema);

export function searchTermsRequest(question: string): ClaudeRequest {
  return buildClaudeRequest({
    settings: SEARCH_TERMS_SETTINGS,
    system: SYSTEM,
    messages: [userText(question)],
    format: TERMS_FORMAT,
  });
}

/** The queries of a structured answer: trimmed, without quotes, deduplicated, capped. Never throws. */
export function parseSearchTerms(text: string): string[] {
  const parsed = parseJsonAnswer(text, termsSchema);
  if (!parsed.ok) {
    return [];
  }
  const terms: string[] = [];
  const seen = new Set<string>();
  for (const query of parsed.value.queries) {
    // A quote would make a phrase of the rest; the index reads plain words.
    const term = query
      .replace(/["“”«»]/gu, ' ')
      .replace(/\s+/gu, ' ')
      .trim()
      .slice(0, MAX_TERM_CHARS);
    const key = term.toLowerCase();
    if (term !== '' && !seen.has(key)) {
      seen.add(key);
      terms.push(term);
    }
  }
  return terms.slice(0, MAX_SEARCH_TERMS);
}

/** English keyword queries for a question, or none when the call fails: search then uses the question alone. */
export async function searchTerms(
  client: ClaudeClient,
  question: string,
  options: { signal?: AbortSignal } = {},
): Promise<string[]> {
  const result = await callClaude(client, searchTermsRequest(question), {
    promptVersion: SEARCH_TERMS_PROMPT_VERSION,
    feature: 'search',
    ...(options.signal === undefined ? {} : { signal: options.signal }),
  });
  return result.ok ? parseSearchTerms(result.text) : [];
}
