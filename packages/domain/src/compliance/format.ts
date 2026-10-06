import type { ComparableValue, ComparisonOp, ProfileValue } from '@pintell/contracts';

import {
  decimalFromNumber,
  decimalToString,
  isIntegral,
  parseDecimal,
  type Decimal,
} from './decimal.js';
import { isMoney } from './operand.js';

/**
 * English fallback rendering of thresholds and operators. The interface
 * formats values in the reader's locale from the structured tokens; these
 * strings serve logs, the operator console and any client without a locale.
 */

/**
 * How a comparator reads inside a phrase that is already a condition
 * ("annual turnover ≥ 5 000 000 USD"), so `==` is `=` rather than spelled out.
 */
export const OPERATOR_SYMBOLS: Readonly<Record<ComparisonOp, string>> = {
  '>=': '\u{2265}',
  '>': '>',
  '<=': '\u{2264}',
  '<': '<',
  '==': '=',
  '!=': '\u{2260}',
};

/**
 * Below this, digits are not grouped. Grouping exists for money — 5000000 and
 * 50000000 are one keystroke apart unseparated and an order of magnitude apart
 * in fact — but a year is a number too, and "2 019" reads as a bug. Every year
 * has four digits and every amount this matters for has more, so the digit
 * count separates the two without guessing from field names.
 */
const GROUPING_FLOOR = 10_000n;

function group(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** A decimal as an operator reads a threshold: "5 000 000", "2019", "1.5", "12 345.67". */
export function formatDecimal(value: Decimal): string {
  const text = decimalToString(
    isIntegral(value) ? { units: value.units / 10n ** BigInt(value.scale), scale: 0 } : value,
  );
  const negative = text.startsWith('-');
  const [whole = '', fraction] = (negative ? text.slice(1) : text).split('.');
  const magnitude = BigInt(whole);
  const grouped = magnitude < GROUPING_FLOOR ? whole : group(whole);
  return `${negative ? '-' : ''}${grouped}${fraction === undefined ? '' : `.${fraction}`}`;
}

/** Any comparable or declared value, rendered for the English fallback. */
export function formatValue(value: ComparableValue | ProfileValue): string {
  if (value === null) {
    return 'not declared';
  }
  if (typeof value === 'boolean') {
    return value ? 'yes' : 'no';
  }
  if (Array.isArray(value)) {
    return value.length === 0 ? 'none' : value.join(', ');
  }
  if (isMoney(value)) {
    const amount = decimalFromNumber(value.amount);
    return `${amount === null ? String(value.amount) : formatDecimal(amount)} ${value.currency}`;
  }
  const number = typeof value === 'number' ? decimalFromNumber(value) : parseDecimal(value);
  if (number !== null) {
    return formatDecimal(number);
  }
  return String(value);
}
