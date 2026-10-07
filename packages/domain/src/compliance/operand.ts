import type { ComparableValue, Money, ProfileValue } from '@pintell/contracts';

import {
  addDecimal,
  compareDecimal,
  type Decimal,
  decimalFromNumber,
  decimalToNumber,
  parseDecimal,
} from './decimal.js';
import { decimalToMinor, isCurrencyCode, minorToMoney, toMinorUnits } from './money.js';
import type { DeclaredValue } from './trace.js';

/**
 * A value ready to compare: what a declared scalar, a record field or a
 * threshold becomes once its type has been decided.
 *
 * Booleans are never numbers. Python treats `True` as `1`, which let the
 * legacy `iso_9001 >= 1` succeed and turned a certificate question into
 * arithmetic; here a boolean compared with a number is simply undecidable.
 */
export type Operand =
  | { readonly type: 'amount'; readonly amount: Amount }
  | { readonly type: 'boolean'; readonly value: boolean }
  /** An ISO `YYYY-MM-DD` date, ordered as text. */
  | { readonly type: 'date'; readonly value: string }
  | { readonly type: 'text'; readonly value: string }
  /** A list of codes or names (a project's services); `==` asks whether it holds the value. */
  | { readonly type: 'set'; readonly values: readonly string[] };

/**
 * A quantity: a plain number, money in one or more currencies, or — for a
 * joint venture's pooled figure — both. Money is held in integer minor units.
 */
export interface Amount {
  readonly unitless: Decimal | null;
  readonly money: ReadonlyMap<string, bigint>;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isMoney(value: ProfileValue | ComparableValue | undefined): value is Money {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function unitlessAmount(value: Decimal): Operand {
  return { type: 'amount', amount: { unitless: value, money: new Map() } };
}

function textOperand(value: string): Operand {
  const number = parseDecimal(value);
  if (number !== null) {
    return unitlessAmount(number);
  }
  return ISO_DATE_RE.test(value.trim())
    ? { type: 'date', value: value.trim() }
    : { type: 'text', value };
}

/**
 * The operand for a declared value or record field; null when nothing was
 * declared. A blank form field and a field never shown are the same state to
 * the person filling it in, so `null`, `undefined` and whitespace all read as
 * undeclared.
 */
export function toOperand(value: ProfileValue | ComparableValue | undefined): Operand | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'boolean') {
    return { type: 'boolean', value };
  }
  if (typeof value === 'number') {
    const number = decimalFromNumber(value);
    return number === null ? { type: 'text', value: String(value) } : unitlessAmount(number);
  }
  if (typeof value === 'string') {
    return value.trim() === '' ? null : textOperand(value);
  }
  if (Array.isArray(value)) {
    // An empty list is a declaration too: "none of these".
    return { type: 'set', values: value.filter((item) => item.trim() !== '') };
  }
  const minor = toMinorUnits(value);
  if (minor === null) {
    return { type: 'text', value: `${String(value.amount)} ${value.currency}` };
  }
  return {
    type: 'amount',
    amount: { unitless: null, money: new Map([[minor.currency, minor.minor]]) },
  };
}

/**
 * The operand for a threshold. A plain number whose unit is a currency code is
 * money in that currency — the shape the legacy rules stored (`value` plus
 * `unit: "USD"`), still accepted so old rows keep their meaning.
 */
export function thresholdOperand(value: ComparableValue, unit: string | undefined): Operand {
  const operand = toOperand(value) ?? { type: 'text', value: '' };
  if (operand.type === 'amount' && operand.amount.unitless !== null && isCurrencyCode(unit)) {
    const currency = unit.trim();
    return {
      type: 'amount',
      amount: {
        unitless: null,
        money: new Map([[currency, decimalToMinor(operand.amount.unitless, currency)]]),
      },
    };
  }
  return operand;
}

/** Pools amounts: plain numbers add, money adds per currency. Nothing is converted here. */
export function sumAmounts(amounts: readonly Amount[]): Amount {
  let unitless: Decimal | null = null;
  const money = new Map<string, bigint>();
  for (const amount of amounts) {
    if (amount.unitless !== null) {
      unitless = unitless === null ? amount.unitless : addDecimal(unitless, amount.unitless);
    }
    for (const [currency, minor] of amount.money) {
      money.set(currency, (money.get(currency) ?? 0n) + minor);
    }
  }
  return { unitless, money };
}

/**
 * The largest of several amounts, per currency: for figures that do not add up
 * across a joint venture (years in operation), the best member's is the JV's.
 */
export function maxAmounts(amounts: readonly Amount[]): Amount {
  let unitless: Decimal | null = null;
  const money = new Map<string, bigint>();
  for (const amount of amounts) {
    if (
      amount.unitless !== null &&
      (unitless === null || compareDecimal(amount.unitless, unitless) > 0)
    ) {
      unitless = amount.unitless;
    }
    for (const [currency, minor] of amount.money) {
      const held = money.get(currency);
      money.set(currency, held === undefined || minor > held ? minor : held);
    }
  }
  return { unitless, money };
}

/** How a pooled amount is shown in a trace. */
export function combinedDisplay(amount: Amount): DeclaredValue {
  return {
    kind: 'combined',
    unitless: amount.unitless === null ? null : decimalToNumber(amount.unitless),
    money: [...amount.money].map(([currency, minor]) => minorToMoney(minor, currency)),
  };
}
