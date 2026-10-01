import { foldCase } from '../text/fold.js';
import { canonical } from '../text/canonical.js';
import { parseDecimal, type Decimal } from './decimal.js';

/**
 * Every number a quote states, in the spellings procurement text uses: digits
 * with or without thousands grouping ("28,000,000.00", "28 000 000",
 * "28.000.000"), a scale word or suffix ("28 million", "USD 28M", "5.6 mln",
 * "1.2bn", "150k"), and cardinal words ("two (2)", "twenty-eight million",
 * "Twenty-two million and four hundred thousand").
 *
 * Returned as normalised decimal keys (`numberKey`), so "28,000,000.00" and
 * "28 million" are one entry. A scaled figure also contributes its bare digits
 * ("28 million" states 28 too): the check this feeds asks whether a number
 * appears at all, and a lenient reader only errs towards accepting a quote.
 */

const SCALES: Readonly<Record<string, number>> = {
  thousand: 3,
  k: 3,
  million: 6,
  mln: 6,
  mn: 6,
  m: 6,
  billion: 9,
  bn: 9,
  b: 9,
};

const DIGITS_RE =
  /(?<![\d.,])(\d{1,3}(?:([,\s])\d{3})(?:\2\d{3})*(?:\.\d+)?|\d{1,3}(?:\.\d{3}){2,}|\d+,\d{1,2}(?=\s*(?:million|mln|mn|billion|bn)\b)|\d+(?:\.\d+)?)(?!\d)(?:\s*(thousand|million|mln|mn|billion|bn|k|m|b)\b)?/giu;

const SMALL: Readonly<Record<string, number>> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

const WORD_SCALES: Readonly<Record<string, bigint>> = {
  thousand: 1_000n,
  million: 1_000_000n,
  billion: 1_000_000_000n,
};

/** A decimal as a key equal for equal values: trailing fractional zeros dropped. */
export function numberKey(value: Decimal): string {
  let { units, scale } = value;
  while (scale > 0 && units % 10n === 0n) {
    units /= 10n;
    scale -= 1;
  }
  return scale === 0 ? units.toString() : `${units.toString()}e-${String(scale)}`;
}

function shifted(value: Decimal, exponent: number): Decimal {
  return exponent <= value.scale
    ? { units: value.units, scale: value.scale - exponent }
    : { units: value.units * 10n ** BigInt(exponent - value.scale), scale: 0 };
}

function digitNumber(written: string): Decimal | null {
  // "28.000.000" (continental grouping) and "5,6 million" (a decimal comma).
  if (/^\d{1,3}(?:\.\d{3}){2,}$/.test(written)) {
    return parseDecimal(written.replaceAll('.', ''));
  }
  if (/^\d+,\d{1,2}$/.test(written)) {
    return parseDecimal(written.replace(',', '.'));
  }
  return parseDecimal(written);
}

function addDigits(text: string, found: Set<string>): void {
  for (const match of text.matchAll(DIGITS_RE)) {
    const value = digitNumber(match[1] ?? '');
    if (value === null) {
      continue;
    }
    found.add(numberKey(value));
    // "at least 5 100 contracts" may be two numbers rather than one grouped one.
    if (match[2]?.trim() === '') {
      for (const part of (match[1] ?? '').split(/\s+/)) {
        const single = parseDecimal(part);
        if (single !== null) {
          found.add(numberKey(single));
        }
      }
    }
    const scale = SCALES[(match[3] ?? '').toLowerCase()];
    if (scale !== undefined) {
      found.add(numberKey(shifted(value, scale)));
    }
  }
}

/** Runs of cardinal words, "twenty-eight million" → 28000000; "and" joins inside a run. */
function addWords(text: string, found: Set<string>): void {
  let total = 0n;
  let current = 0n;
  let active = false;
  const flush = (): void => {
    if (active) {
      found.add((total + current).toString());
    }
    total = 0n;
    current = 0n;
    active = false;
  };
  for (const word of text.split(/[^a-z]+/)) {
    const small = SMALL[word];
    const scale = WORD_SCALES[word];
    if (small !== undefined) {
      current += BigInt(small);
      active = true;
    } else if (word === 'hundred' && active) {
      current = (current === 0n ? 1n : current) * 100n;
    } else if (scale !== undefined && active) {
      total += (current === 0n ? 1n : current) * scale;
      current = 0n;
    } else if (!(word === 'and' && active)) {
      flush();
    }
  }
  flush();
}

/** The numbers a quote states, as `numberKey`s. */
export function quotedNumbers(quote: string): ReadonlySet<string> {
  const text = foldCase(canonical(quote));
  const found = new Set<string>();
  addDigits(text, found);
  addWords(text, found);
  return found;
}
