import type { Money } from '@pintell/contracts';

import { decimalToNumber, parseDecimal, type Decimal } from '../decimal.js';

/**
 * Currency amounts as procurement English writes them: "USD 22,400,000.00",
 * "US$ 4,000,000", "EUR 1.2 million", "5 000 000 000 UZS", "USD 5m".
 *
 * Amounts in a local currency are read, never converted here. Which rate to
 * apply — which day's, from which source — is decided when a threshold is
 * compared (the engine's injected rates), not when it is read; a conversion
 * guessed at extraction time would silently move a threshold by tens of
 * percent and freeze that guess into the stored row.
 */

const CODES = 'USD|EUR|UZS|KGS|TJS|GEL|MDL|UAH';

/** Written before the amount: codes and symbols. */
const PREFIX = `${CODES}|US\\$|€|\\$`;

/** Written after the amount: codes and the words notices spell currencies in. */
const SUFFIX = `${CODES}|US dollars?|United States dollars?|euros?|soums?|so'm`;

/**
 * Digits with consistent thousands grouping, or plain digits, never followed
 * by more digits or by a separator and a digit — "5.000.000" (a continental
 * format) matches nothing rather than reading as five.
 */
const AMOUNT = String.raw`\d{1,3}(?:[,\s]\d{3})+(?:\.\d+)?(?![\d]|[.,]\d)|\d+(?:\.\d+)?(?![\d]|[.,]\d)`;

const SCALE = String.raw`\s*(?:million|billion|thousand|mln|mn|bn)\b|(?:m|k)\b`;

/** One pattern, so a prefixed and a suffixed reading can never overlap. */
const MONEY_RE = new RegExp(
  `(?<![A-Za-z])(?<pre>${PREFIX})\\s*(?<amountA>${AMOUNT})(?<scaleA>${SCALE})?` +
    `|(?<amountB>${AMOUNT})(?<scaleB>${SCALE})?\\s*(?<post>${SUFFIX})\\b`,
  'gi',
);

const CURRENCY_ALIASES = new Map<string, string>([
  ['US$', 'USD'],
  ['$', 'USD'],
  ['€', 'EUR'],
  ['US DOLLAR', 'USD'],
  ['US DOLLARS', 'USD'],
  ['UNITED STATES DOLLAR', 'USD'],
  ['UNITED STATES DOLLARS', 'USD'],
  ['EURO', 'EUR'],
  ['EUROS', 'EUR'],
  ['SOUM', 'UZS'],
  ['SOUMS', 'UZS'],
  ["SO'M", 'UZS'],
]);

const SCALE_EXPONENTS = new Map<string, number>([
  ['thousand', 3],
  ['k', 3],
  ['million', 6],
  ['mln', 6],
  ['mn', 6],
  ['m', 6],
  ['billion', 9],
  ['bn', 9],
]);

export interface FoundMoney {
  readonly amount: Decimal;
  readonly currency: string;
}

function currencyOf(written: string): string {
  const upper = written.replace(/\s+/g, ' ').toUpperCase();
  return CURRENCY_ALIASES.get(upper) ?? upper;
}

function scaled(amount: Decimal, scale: string | undefined): Decimal {
  const exponent = SCALE_EXPONENTS.get((scale ?? '').trim().toLowerCase()) ?? 0;
  if (exponent <= amount.scale) {
    return { units: amount.units, scale: amount.scale - exponent };
  }
  return { units: amount.units * 10n ** BigInt(exponent - amount.scale), scale: 0 };
}

/** Every currency amount in a fragment, in order of appearance. */
export function parseMoney(text: string): FoundMoney[] {
  const found: FoundMoney[] = [];
  for (const match of text.matchAll(MONEY_RE)) {
    const groups = match.groups ?? {};
    const written = groups.pre ?? groups.post;
    const digits = groups.amountA ?? groups.amountB;
    if (written === undefined || digits === undefined) {
      continue;
    }
    const amount = parseDecimal(digits.replace(/[,\s]/g, ''));
    if (amount !== null) {
      found.push({
        amount: scaled(amount, groups.scaleA ?? groups.scaleB),
        currency: currencyOf(written),
      });
    }
  }
  return found;
}

/**
 * The amounts in the currency the sentence states first. "USD 1,000,000 or
 * the equivalent in UZS 12,500,000,000" names one threshold twice; picking the
 * larger number across currencies — as the legacy rules did — would read the
 * UZS figure as dollars.
 */
export function primaryAmounts(found: readonly FoundMoney[]): FoundMoney[] {
  const [first] = found;
  return first === undefined ? [] : found.filter((money) => money.currency === first.currency);
}

export function toMoney(found: FoundMoney): Money {
  return { amount: decimalToNumber(found.amount), currency: found.currency };
}
