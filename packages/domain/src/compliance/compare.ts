import type { ComparisonOp, UnknownReason, Verdict } from '@pintell/contracts';

import { compareBigInt, compareDecimal, type Sign } from './decimal.js';
import {
  convertMinor,
  isCurrencyCode,
  usableRate,
  type FxConversion,
  type FxRates,
} from './money.js';
import type { Amount, Operand } from './operand.js';
import { matchText, type TextMatch } from './text-match.js';

/**
 * One comparison, answered in three values.
 *
 * A malformed or mismatched comparison degrades to `unknown` rather than
 * throwing: "we cannot tell" is an answer the interface can act on, while an
 * exception would take down the whole assessment for one bad row.
 */
export interface Comparison {
  readonly verdict: Verdict;
  readonly reason: UnknownReason | null;
  readonly conversions: readonly FxConversion[];
}

export interface CompareOptions {
  readonly fx: FxRates | null;
  /** The threshold's non-monetary unit, if any ("years", "%"). */
  readonly unit?: string | undefined;
  /**
   * The declared amount is a lower bound: some joint-venture members have not
   * declared it yet. Their contributions are assumed non-negative, so only an
   * answer those contributions could not overturn is definite.
   */
  readonly openAbove?: boolean | undefined;
}

export const UNDECIDED: Comparison = { verdict: 'unknown', reason: null, conversions: [] };

function undecided(reason: UnknownReason): Comparison {
  return { verdict: 'unknown', reason, conversions: [] };
}

/**
 * The verdict of `op` when the left side is somewhere in `[low, high]`, given
 * each bound's sign against the target (`high` null: unbounded above). The
 * answer is definite only when it holds, or fails, for every value in range.
 * With `low === high` this is ordinary comparison.
 */
export function rangeVerdict(op: ComparisonOp, low: Sign, high: Sign | null): Verdict {
  const [holds, fails] = bounds(op, low, high ?? 1);
  if (holds) {
    return 'satisfied';
  }
  return fails ? 'failed' : 'unknown';
}

/** Whether `op` holds for every value in range, and whether it fails for every one. */
function bounds(op: ComparisonOp, low: Sign, top: Sign): [boolean, boolean] {
  switch (op) {
    case '>=':
      return [low >= 0, top < 0];
    case '>':
      return [low > 0, top <= 0];
    case '<=':
      return [top <= 0, low > 0];
    case '<':
      return [top < 0, low >= 0];
    case '==':
      return [low === 0 && top === 0, low > 0 || top < 0];
    case '!=':
      return [low > 0 || top < 0, low === 0 && top === 0];
  }
}

function compareText(left: string, right: string): Sign {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

function decided(op: ComparisonOp, sign: Sign, options: CompareOptions): Comparison {
  const verdict = rangeVerdict(op, sign, options.openAbove === true ? null : sign);
  return { verdict, reason: verdict === 'unknown' ? 'missing_value' : null, conversions: [] };
}

function compareAmounts(
  op: ComparisonOp,
  declared: Amount,
  required: Amount,
  options: CompareOptions,
): Comparison {
  const [threshold] = required.money;
  if (required.unitless !== null && threshold === undefined) {
    if (declared.money.size > 0) {
      // Money against a plain number: without a currency on the threshold
      // there is nothing to convert to. A threshold measured in some other
      // unit ("years") is a unit mismatch rather than a currency one.
      const unit = options.unit?.trim() ?? '';
      return undecided(
        unit !== '' && !isCurrencyCode(unit) ? 'unit_mismatch' : 'currency_mismatch',
      );
    }
    if (declared.unitless === null) {
      return UNDECIDED;
    }
    return decided(op, compareDecimal(declared.unitless, required.unitless), options);
  }
  if (threshold === undefined || required.unitless !== null || required.money.size > 1) {
    return UNDECIDED;
  }
  // A plain declared number against money: its currency is unknown, and
  // assuming the threshold's would be exactly the R8 error.
  if (declared.unitless !== null) {
    return undecided('currency_mismatch');
  }
  const [target, targetMinor] = threshold;
  let total = 0n;
  const conversions: FxConversion[] = [];
  for (const [currency, minor] of declared.money) {
    if (currency === target) {
      total += minor;
      continue;
    }
    const rate = usableRate(options.fx, currency, target);
    if (rate === null) {
      return undecided('currency_mismatch');
    }
    // A rate too old to rest a verdict on is known, and still not usable.
    if (options.fx?.isStale?.(currency, target) === true) {
      return undecided('stale_rate');
    }
    total += convertMinor(minor, currency, target, rate);
    conversions.push({
      from: currency,
      to: target,
      rate,
      date: options.fx?.rateDate?.(currency, target) ?? null,
    });
  }
  return { ...decided(op, compareBigInt(total, targetMinor), options), conversions };
}

function equality(op: ComparisonOp, equal: boolean): Comparison {
  if (op === '==') {
    return { verdict: equal ? 'satisfied' : 'failed', reason: null, conversions: [] };
  }
  if (op === '!=') {
    return { verdict: equal ? 'failed' : 'satisfied', reason: null, conversions: [] };
  }
  // An alphabetical ">=" on certificate names, or an ordering of yes and no,
  // would be nonsense presented as a verdict.
  return UNDECIDED;
}

/**
 * Text against text: a match or a mismatch is an ordinary equality; a
 * declaration that may or may not name what was asked ("ISO 9001" against
 * "ISO 9001:2015") is left open rather than failed.
 */
export function textEquality(op: ComparisonOp, match: TextMatch): Comparison {
  return match === 'undecided' ? UNDECIDED : equality(op, match === 'match');
}

/**
 * Compares a declared operand with a threshold. Different kinds never compare:
 * a boolean against a number, or text against money, is `unknown` with no
 * reason — the requirement or the declaration is malformed, not missing.
 */
export function compareOperands(
  op: ComparisonOp,
  declared: Operand,
  required: Operand,
  options: CompareOptions,
): Comparison {
  if (declared.type === 'amount' && required.type === 'amount') {
    return compareAmounts(op, declared.amount, required.amount, options);
  }
  if (declared.type === 'boolean' && required.type === 'boolean') {
    return equality(op, declared.value === required.value);
  }
  if (declared.type === 'text' && required.type === 'text') {
    return textEquality(op, matchText(declared.value, required.value));
  }
  if (declared.type === 'date' && required.type === 'date') {
    // ISO dates order correctly as plain code-unit strings.
    return decided(op, compareText(declared.value, required.value), { fx: null });
  }
  if (declared.type === 'set' && required.type === 'text') {
    // A list holds the value or it does not: membership, never an ordering.
    const held = declared.values.some((value) => matchText(value, required.value) === 'match');
    return equality(op, held);
  }
  return UNDECIDED;
}
