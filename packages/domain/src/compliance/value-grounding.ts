import type { ComparableValue, ExpressionNode, RecordFilter } from '@pintell/contracts';

import { decimalFromNumber } from './decimal.js';
import { numberKey, quotedNumbers } from './quote-numbers.js';

/**
 * Do the numbers of a criterion appear in its own quote?
 *
 * A quote found verbatim proves the sentence exists; it does not prove the
 * threshold came from it. A model that quotes "average annual turnover of USD
 * 28,000,000" and writes 38,000,000 into the tree passes the quote check and
 * fails a bidder on a number nobody printed. So every amount, count and year
 * of a model-read tree must be stated in its quote — in any spelling
 * `quotedNumbers` reads — or the row is `value_mismatch` and withheld.
 *
 * Two allowances, both for numbers a faithful reading cannot find printed:
 * a count of one ("a similar contract" states it without a digit), and a
 * completion-year floor the notice left to arithmetic ("within the last ten
 * years" read against its publication year, as the prompt instructs).
 *
 * And one place besides the quote: the period a criteria table states once
 * for its rows ("Period: from 01/2021 to deadline for submission of
 * proposals"), passed as `period`. It grounds what it can state, a calendar
 * year of a record and a number of years its range spans, and nothing else:
 * thirteen of the fourteen withheld rows of seven EBRD notices were
 * experience rows whose year floor came from it (2026-12-03).
 */

interface StatedNumber {
  readonly value: number;
  /** A calendar year a record field is compared with (`completed_year >= 2016`). */
  readonly year: boolean;
  /** A count of records, where one needs no digit. */
  readonly count: boolean;
  /** A code on a scale, stated in words rather than digits ("a master's degree" is 2). */
  readonly words?: RegExp;
  /** A number of years (`audited_financial_statements_years >= 3`), which a stated range spans. */
  readonly span?: boolean;
}

/** A scalar counting years: by its key, or by its unit. */
function countsYears(key: string, unit: string | undefined): boolean {
  return key.endsWith('_years') || unit?.trim().toLowerCase() === 'years';
}

/**
 * Scalars whose number is a code on a closed scale, never printed as such: the
 * quote grounds the code by naming its level. `academic_degree_level` follows
 * ACADEMIC_DEGREE_LEVELS (1 bachelor, 2 master, 3 doctorate); an "advanced
 * university degree" is a master's or higher.
 */
const SCALE_WORDS: Readonly<Record<string, Readonly<Record<number, RegExp>>>> = {
  academic_degree_level: {
    1: /bachelor|undergraduate|college degree|university degree|first degree|\bb\.?\s?(?:sc|a|eng)\b/iu,
    2: /master|magist|advanced (?:university )?degree|post-?graduate|graduate degree|\bm\.?\s?(?:sc|a|ba|eng)\b/iu,
    3: /doctor|ph\.?\s?d/iu,
  },
};

const YEAR_FIELD_RE = /(?:^|_)year$/;

function isCalendarYear(name: string, value: number): boolean {
  return YEAR_FIELD_RE.test(name) && Number.isInteger(value) && value >= 1900 && value <= 2200;
}

function valueNumber(name: string, value: ComparableValue): StatedNumber | null {
  if (typeof value === 'number') {
    return { value, year: isCalendarYear(name, value), count: false };
  }
  if (typeof value === 'object') {
    return { value: value.amount, year: false, count: false };
  }
  return null;
}

function filterNumbers(where: readonly RecordFilter[] | undefined): StatedNumber[] {
  return (where ?? []).flatMap((filter) => {
    // Code alternatives hold no number to ground.
    const stated = Array.isArray(filter.value) ? null : valueNumber(filter.field, filter.value);
    return stated === null ? [] : [stated];
  });
}

/** Every number a tree compares with, depth first. */
export function expressionNumbers(node: ExpressionNode): StatedNumber[] {
  switch (node.kind) {
    case 'scalar': {
      const stated = valueNumber(node.key, node.value);
      if (stated === null) {
        return [];
      }
      const words = SCALE_WORDS[node.key]?.[stated.value];
      const span = countsYears(node.key, node.unit);
      return [{ ...stated, ...(words === undefined ? {} : { words }), ...(span ? { span } : {}) }];
    }
    case 'count':
      return [{ value: node.value, year: false, count: true }, ...filterNumbers(node.where)];
    case 'exists':
      return filterNumbers(node.where);
    case 'all':
    case 'any':
      return node.children.flatMap(expressionNumbers);
    case 'not':
      return expressionNumbers(node.child);
  }
}

function keyOf(value: number): string | null {
  const decimal = decimalFromNumber(value);
  return decimal === null ? null : numberKey(decimal);
}

/** A year floor the quote leaves to arithmetic: "the last N years" against the publication year. */
function derivedYear(
  year: number,
  stated: ReadonlySet<string>,
  referenceYear: number | null,
): boolean {
  if (referenceYear === null) {
    return false;
  }
  // `year - N + 1` is what the prompt asks for; `year - N` is the other common reading.
  return [referenceYear - year + 1, referenceYear - year].some(
    (window) => window > 0 && window <= 50 && stated.has(String(window)),
  );
}

const CALENDAR_YEAR_RE = /\b(?:19|20)\d{2}\b/gu;

/** The numbers of years a stated range spans: "01/2023 to 12/2025" is 3 (or 2, counted between). */
function rangeSpans(text: string): ReadonlySet<number> {
  const years = [...text.matchAll(CALENDAR_YEAR_RE)].map((match) => Number(match[0]));
  const first = years.at(0);
  const last = years.at(-1);
  if (first === undefined || last === undefined || last <= first) {
    return new Set();
  }
  return new Set([last - first + 1, last - first]);
}

/**
 * The numbers of `expression` that `quote` does not state, as written in the
 * tree; empty when every one is grounded. `period` is the period line of the
 * table the quote is a row of, when it has one.
 */
export function ungroundedNumbers(
  expression: ExpressionNode,
  quote: string,
  referenceYear: number | null = null,
  period = '',
): number[] {
  const stated = quotedNumbers(quote);
  const periodYears = period === '' ? new Set<string>() : quotedNumbers(period);
  const spans = rangeSpans(period);
  return expressionNumbers(expression).flatMap((number) => {
    const periodKey = keyOf(number.value);
    if (number.year && periodKey !== null && periodYears.has(periodKey)) {
      return [];
    }
    if (number.span === true && spans.has(number.value)) {
      return [];
    }
    if (number.count && (number.value === 0 || number.value === 1)) {
      return [];
    }
    if (number.words?.test(quote) === true) {
      return [];
    }
    const key = keyOf(number.value);
    if (key !== null && stated.has(key)) {
      return [];
    }
    if (number.year && derivedYear(number.value, stated, referenceYear)) {
      return [];
    }
    return [number.value];
  });
}
