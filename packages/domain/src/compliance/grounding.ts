import type { Grounding } from '@pintell/contracts';

import { containsQuote, QuoteMatcher } from '../text/quote.js';

/**
 * Does the quote an extraction claims actually appear in what it read?
 *
 * The output is a published number: the grounding rate backs the product's
 * headline claim — no assertion without a verifiable quote — so this is the
 * one place that decides it, and it decides by exact canonical match only.
 *
 * A failed check is data, not an error. The row is stored `not_found` and
 * withheld from every verdict; discarding it instead would leave the model's
 * mistakes uncounted and the accuracy claim unfalsifiable.
 *
 * No layer is exempt. The legacy L0 layer, whose evidence was a clause of the
 * Procurement Regulations rather than of the tender, needed an `unchecked`
 * state; with it gone every layer reads a document we hold, so every claim is
 * answerable against the text it came from.
 */
export type GroundingVerdict = Extract<Grounding, 'verified' | 'not_found' | 'value_mismatch'>;

/** What a quote check alone can conclude; the numbers are checked separately (`ungroundedNumbers`). */
export type QuoteVerdict = Extract<GroundingVerdict, 'verified' | 'not_found'>;

/**
 * The grounding state of one quote against its source.
 *
 * Both degenerate inputs are `not_found`, deliberately. An empty quote is
 * already a contract violation — a proposal nobody can check. An empty source
 * means nothing can be confirmed; `unchecked` would be the literal word, but
 * `unchecked` rows would reach a bidder's verdict unverified, and where the
 * safe answer and the literal one diverge, the safe one wins.
 */
export function verifyQuote(
  quote: string | null | undefined,
  source: string | null | undefined,
): QuoteVerdict {
  return containsQuote(source, quote) ? 'verified' : 'not_found';
}

/** `verifyQuote` against one source many times, canonicalising the source once. */
export function sourceVerifier(
  source: string | null | undefined,
): (quote: string | null | undefined) => QuoteVerdict {
  const matcher = new QuoteMatcher(source);
  return (quote) => (matcher.contains(quote) ? 'verified' : 'not_found');
}

/**
 * The counts behind a grounding rate. The ratio alone is not reportable: 94%
 * over eleven requirements and over eleven hundred are different claims.
 */
export interface GroundingRate {
  readonly verified: number;
  readonly notFound: number;
  /** Quote found, a number of the criterion not in it — as much a miss as `notFound`. */
  readonly valueMismatch: number;
  readonly unchecked: number;
  /** Rows where the question applied and was answered. */
  readonly checked: number;
  readonly total: number;
  /**
   * Verified over checked. `unchecked` rows are left out of the denominator —
   * counting an unanswered question as a pass would let a layer that verifies
   * nothing raise the rate. Null when nothing was checked: an empty corpus has
   * no grounding rate, and zero would read as total failure.
   */
  readonly rate: number | null;
}

export function groundingRate(states: Iterable<Grounding>): GroundingRate {
  let verified = 0;
  let notFound = 0;
  let valueMismatch = 0;
  let unchecked = 0;
  for (const state of states) {
    if (state === 'verified') {
      verified += 1;
    } else if (state === 'not_found') {
      notFound += 1;
    } else if (state === 'value_mismatch') {
      valueMismatch += 1;
    } else {
      unchecked += 1;
    }
  }
  const checked = verified + notFound + valueMismatch;
  return {
    verified,
    notFound,
    valueMismatch,
    unchecked,
    checked,
    total: checked + unchecked,
    rate: checked === 0 ? null : verified / checked,
  };
}

/** Whether a row may take part in a verdict or be shown as a fact. */
export function isUsable(grounding: Grounding): boolean {
  return grounding !== 'not_found' && grounding !== 'value_mismatch';
}
