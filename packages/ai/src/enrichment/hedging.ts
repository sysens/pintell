/**
 * Prose a model writes instead of leaving a value out ("Not specified in the
 * provided search results.") — stored, it would be shown as a fact.
 */
export const MISSING_VALUE =
  /^(?:n\/?a|none|unknown|unspecified|not\s+(?:specified|available|found|mentioned|provided|listed|stated|publicly)|no\s+(?:information|data)|-+)(?![\p{L}\p{N}])/iu;

/**
 * A model reasoning inside an answer — observed live: a UNIT of "Energy
 * (implied by ... isn't explicitly stated)". A published value never hedges,
 * so a hedged one is discarded rather than stored as fact.
 */
export const HEDGE =
  /not\s+explicitly|isn'?t\s+explicitly|implied\s+by|inferred|based\s+on\s+(?:the\s+)?(?:report|search|available)|appears?\s+to\s+be|likely|presumably|search\s+results|though\s+a\s+specific/i;

export function isHedged(text: string): boolean {
  return HEDGE.test(text);
}
