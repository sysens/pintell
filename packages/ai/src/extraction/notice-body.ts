import type { CanonicalRequirementKey } from '@pintell/contracts';

import { sentenceSpans } from './sentences.js';

/**
 * How much of a notice body L2 sends, in characters of canonical text.
 *
 * Measured over 4,000 notices with a body: median 1,070 characters, p95 5,112,
 * p99 13,908, longest 54,887. 20,000 sends 99.25% of the corpus whole; the rest
 * carry an annexed scope of works whose tail is description, not criteria.
 * Rejected: sending only the sentences that look like criteria — that selector
 * would be deciding what a requirement looks like, which is exactly L1's blind
 * spot and the reason L2 exists.
 */
export const MAX_SOURCE_CHARS = 20_000;

/**
 * Language that has to appear somewhere before an L2 request can pay off: a
 * *necessary* condition for any criterion (L1's rules are *sufficient*
 * conditions for specific ones). 42% of notice bodies contain one of these; the
 * other 58% are announcements, and a request buys the correct "nothing" at full
 * price. Widening the English list moved that split by 0.6 points. The Russian
 * half is new: CIS borrowers publish Russian bodies, and an English-only gate
 * silently skipped every one of them.
 */
export const REQUIREMENT_LANGUAGE =
  /qualif|eligib|shall|must|required|requirement|minimum|at least|not less than|no less than|turnover|liquid asset|bid security|net worth|cash[-\s]?flow|certif|licen[cs]|registration|accredit|experien|personnel|audited|financial statement|capabilit|capacit|квалификац|требовани|должн|не менее|опыт|оборот|сертифика|лицензи|регистрац|аудирован/iu;

// The four topics L1 reads by rule, ported with the rules (L1's own patterns).
const TURNOVER = /annual\s+(?:\w+\s+)?turnover/i;
const LIQUID = /liquid assets|cash[-\s]?flow requirement/i;
const BID_SECURITY = /bid security|bid[-\s]securing declaration/i;
const CONTRACTS =
  /(?:participation|experience)\b[\s\S]{0,200}?\bcontracts?\b|similar\s+(?:contracts?|nature)/i;

/**
 * A key an earlier layer established, mapped to the pattern that recognises the
 * sentence it was read from. Only rule-readable keys appear: a sentence can be
 * attributed to the layer that already read it only when that layer is a rule.
 */
export const KEY_TOPICS: Readonly<Partial<Record<CanonicalRequirementKey, RegExp>>> = {
  annual_turnover_avg: TURNOVER,
  liquid_assets: LIQUID,
  financial_resources_access: LIQUID,
  similar_contracts_count: CONTRACTS,
  bid_security: BID_SECURITY,
};

export interface BoundedSource {
  /** A literal prefix of the canonical body, ending on a sentence boundary. */
  text: string;
  sentencesSent: number;
  sentencesTotal: number;
}

/**
 * The canonical text to send, cut at a whole-sentence boundary.
 *
 * The guarantee is that a quote is checkable against what the model was shown:
 * a mid-sentence cut would be copied faithfully by the model and then fail
 * grounding against the notice, a correct extraction recorded as a
 * hallucination. Sentences go in whole and in order, and the first that does
 * not fit ends the payload (skipping it would show the model two clauses as
 * neighbours that are not). A first sentence longer than the whole budget is
 * sent anyway — the body is one unpunctuated block, and sending nothing would be
 * a silent gap.
 */
export function boundSource(canonicalText: string, maxChars = MAX_SOURCE_CHARS): BoundedSource {
  const spans = sentenceSpans(canonicalText);
  const first = spans[0];
  if (first === undefined) {
    return { text: '', sentencesSent: 0, sentencesTotal: 0 };
  }
  let kept = 1;
  let end = first.end;
  for (const span of spans.slice(1)) {
    if (span.end - first.start > maxChars) {
      break;
    }
    kept += 1;
    end = span.end;
  }
  return {
    text: canonicalText.slice(first.start, end),
    sentencesSent: kept,
    sentencesTotal: spans.length,
  };
}

export const SKIP_REASONS = ['empty_body', 'no_requirement_language', 'already_read'] as const;
export type SkipReason = (typeof SKIP_REASONS)[number];

/**
 * Why not to spend a request on this payload, or null to spend one. Cheapest
 * refusal first: an empty body; no requirement-shaped sentence anywhere; every
 * requirement-shaped sentence already attributed to an excluded key's topic.
 *
 * The last has a known, bounded cost: a sentence naming an excluded criterion
 * and an unrelated one together counts as read. It needs every other
 * requirement sentence to be covered too, and the alternative is a paid request
 * on every notice L1 already answered for free.
 */
export function worthAsking(payload: string, excludeKeys: Iterable<string>): SkipReason | null {
  if (payload.trim() === '') {
    return 'empty_body';
  }
  const candidates = sentenceSpans(payload)
    .map((span) => payload.slice(span.start, span.end))
    .filter((sentence) => REQUIREMENT_LANGUAGE.test(sentence));
  if (candidates.length === 0) {
    return 'no_requirement_language';
  }
  const topics = topicsFor(excludeKeys);
  if (
    topics.length > 0 &&
    candidates.every((sentence) => topics.some((topic) => topic.test(sentence)))
  ) {
    return 'already_read';
  }
  return null;
}

function topicsFor(keys: Iterable<string>): RegExp[] {
  const topics: RegExp[] = [];
  for (const key of keys) {
    const topic = (KEY_TOPICS as Readonly<Record<string, RegExp | undefined>>)[key];
    if (topic !== undefined && !topics.includes(topic)) {
      topics.push(topic);
    }
  }
  return topics;
}

export interface PreparedNoticeBody {
  source: BoundedSource;
  /** Null when the request is worth making. */
  skip: SkipReason | null;
}

/** L2 input preparation: bound the canonical body, then apply the worth-asking gate. */
export function prepareNoticeBody(
  canonicalText: string,
  excludeKeys: Iterable<string> = [],
  maxChars = MAX_SOURCE_CHARS,
): PreparedNoticeBody {
  const source = boundSource(canonicalText, maxChars);
  return { source, skip: worthAsking(source.text, excludeKeys) };
}
