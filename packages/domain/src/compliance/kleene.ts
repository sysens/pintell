import type { Verdict } from '@pintell/contracts';

/**
 * Kleene's three-valued logic (legacy D3). A missing answer is not a "no":
 * telling a bidder they are ineligible because *we* lack a number is the one
 * error that costs them money, so `unknown` must survive composition through
 * `all`, `any` and `not` rather than only at the leaves.
 *
 * An empty group is `unknown`, not vacuously true or false. Both vacuous
 * answers are almost certainly an extraction bug, and neither is one a bidder
 * should be given.
 */

/** Conjunction: one failure decides it; otherwise doubt wins. */
export function kleeneAnd(verdicts: Iterable<Verdict>): Verdict {
  let seen = false;
  let doubt = false;
  for (const verdict of verdicts) {
    seen = true;
    if (verdict === 'failed') {
      return 'failed';
    }
    doubt ||= verdict === 'unknown';
  }
  return !seen || doubt ? 'unknown' : 'satisfied';
}

/** Disjunction: one success decides it; otherwise doubt wins. */
export function kleeneOr(verdicts: Iterable<Verdict>): Verdict {
  let seen = false;
  let doubt = false;
  for (const verdict of verdicts) {
    seen = true;
    if (verdict === 'satisfied') {
      return 'satisfied';
    }
    doubt ||= verdict === 'unknown';
  }
  return !seen || doubt ? 'unknown' : 'failed';
}

export function kleeneNot(verdict: Verdict): Verdict {
  if (verdict === 'satisfied') {
    return 'failed';
  }
  return verdict === 'failed' ? 'satisfied' : 'unknown';
}
