/**
 * Exact decimal numbers for thresholds and declared values.
 *
 * The legacy engine used Python's `Decimal`, and a verdict has to be
 * reproducible by hand from the same inputs: 0.1 + 0.2 must equal 0.3 when a
 * joint venture's figures are pooled. A value is `units / 10^scale` with
 * `units` a bigint, so comparison and addition are exact at any magnitude.
 */
export interface Decimal {
  readonly units: bigint;
  /** Digits after the decimal point; never negative. */
  readonly scale: number;
}

/**
 * Exponents beyond this are refused. A JavaScript number never needs more than
 * about 324; a string asking for `1e999999` is not a figure anyone declared,
 * and honouring it would build a million-digit integer.
 */
const MAX_EXPONENT = 400;

const PLAIN_RE = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d{1,4}))?$/;

/**
 * Thousands grouping as vendors type it: "1,234,567.5", "5 000 000". The
 * separator must be consistent and every group three digits, so "1,5" (a
 * decimal comma) is refused rather than read as fifteen — the legacy engine
 * stripped every comma and turned it into 15.
 */
const GROUPED_RE = /^[+-]?\d{1,3}([,\s\u{00A0}\u{202F}])\d{3}(?:\1\d{3})*(?:\.\d+)?$/u;

const SEPARATOR_RE = /[,\s\u{00A0}\u{202F}]/gu;

function pow10(exponent: number): bigint {
  return 10n ** BigInt(exponent);
}

function fromParts(
  sign: string,
  whole: string,
  fraction: string,
  exponent: number,
): Decimal | null {
  if (Math.abs(exponent) > MAX_EXPONENT) {
    return null;
  }
  const magnitude = BigInt(`${whole === '' ? '0' : whole}${fraction}`);
  const units = sign === '-' ? -magnitude : magnitude;
  const scale = fraction.length - exponent;
  return scale >= 0 ? { units, scale } : { units: units * pow10(-scale), scale: 0 };
}

/** A decimal from text, or null when the text is not a plain number. */
export function parseDecimal(text: string): Decimal | null {
  let candidate = text.trim();
  if (candidate === '') {
    return null;
  }
  if (GROUPED_RE.test(candidate)) {
    candidate = candidate.replace(SEPARATOR_RE, '');
  }
  const match = PLAIN_RE.exec(candidate);
  if (match === null) {
    return null;
  }
  const [, sign = '', whole = '', fraction = '', bareFraction, exponent = '0'] = match;
  return bareFraction === undefined
    ? fromParts(sign, whole, fraction, Number(exponent))
    : fromParts(sign, '', bareFraction, Number(exponent));
}

/**
 * A decimal from a JavaScript number, through its shortest round-trip string —
 * so `0.1` is exactly one tenth, as Python's `Decimal(str(0.1))` is.
 */
export function decimalFromNumber(value: number): Decimal | null {
  return Number.isFinite(value) ? parseDecimal(String(value)) : null;
}

function aligned(left: Decimal, right: Decimal): [bigint, bigint, number] {
  const scale = Math.max(left.scale, right.scale);
  return [left.units * pow10(scale - left.scale), right.units * pow10(scale - right.scale), scale];
}

export type Sign = -1 | 0 | 1;

export function compareBigInt(left: bigint, right: bigint): Sign {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

export function compareDecimal(left: Decimal, right: Decimal): Sign {
  const [a, b] = aligned(left, right);
  return compareBigInt(a, b);
}

export function addDecimal(left: Decimal, right: Decimal): Decimal {
  const [a, b, scale] = aligned(left, right);
  return { units: a + b, scale };
}

export function isIntegral(value: Decimal): boolean {
  return value.units % pow10(value.scale) === 0n;
}

/** Integer division rounding half away from zero. `divisor` must be positive. */
export function divideRounded(dividend: bigint, divisor: bigint): bigint {
  const quotient = dividend / divisor;
  const remainder = dividend % divisor;
  if (remainder * 2n >= divisor) {
    return quotient + 1n;
  }
  if (remainder * 2n <= -divisor) {
    return quotient - 1n;
  }
  return quotient;
}

/** The value as an integer count of `10^-digits`, rounded half away from zero. */
export function toScaledInteger(value: Decimal, digits: number): bigint {
  if (digits >= value.scale) {
    return value.units * pow10(digits - value.scale);
  }
  return divideRounded(value.units, pow10(value.scale - digits));
}

/** Plain positional text, keeping the scale ("1.50" stays "1.50"). */
export function decimalToString(value: Decimal): string {
  const negative = value.units < 0n;
  const digits = (negative ? -value.units : value.units).toString().padStart(value.scale + 1, '0');
  const whole = digits.slice(0, digits.length - value.scale);
  const fraction = digits.slice(digits.length - value.scale);
  return `${negative ? '-' : ''}${whole}${fraction === '' ? '' : `.${fraction}`}`;
}

/** Scaled integer back to plain text, e.g. minor units to "1234.50". */
export function scaledToString(units: bigint, digits: number): string {
  return decimalToString({ units, scale: digits });
}

/** For display only; comparison and arithmetic never go through a float. */
export function decimalToNumber(value: Decimal): number {
  return Number(decimalToString(value));
}
