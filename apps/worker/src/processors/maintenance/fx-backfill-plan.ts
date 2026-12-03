import { currencyCode, epochDay, NEAR_RATE_DAYS } from '@pintell/domain/radar';

import { REFERENCE_WINDOW_DAYS } from '../ingest/cbu-rates.js';
import type { EcbDay } from '../ingest/ecb-rates.js';

/** A currency a World Bank award or its estimate is priced in, on the day the radar converts it. */
export interface DayCurrency {
  /** `YYYY-MM-DD`: the award date, else the notice date. */
  readonly day: string;
  /** As stored: an ISO code, a code in other case, or a printed name. */
  readonly currency: string;
}

/** A day the radar converts prices on, with the currencies it converts there. */
export interface NeededDay {
  readonly date: string;
  readonly currencies: readonly string[];
}

const ISO_CODE = /^[A-Z]{3}$/;
const DAY_MS = 86_400_000;

/**
 * The days that need a rate. Currencies are read as the radar reads them
 * (`currencyCode`: "rur" is RUB, "Kyrgyzstan Som" is KGS); a name it does not
 * know is never looked up, so it asks for nothing. A day priced only in US
 * dollars needs no rate. Oldest first.
 */
export function neededDays(rows: readonly DayCurrency[]): NeededDay[] {
  const byDay = new Map<string, Set<string>>();
  for (const row of rows) {
    const code = currencyCode(row.currency, row.day);
    if (!ISO_CODE.test(code) || code === 'USD' || epochDay(row.day) === null) {
      continue;
    }
    byDay.set(row.day, (byDay.get(row.day) ?? new Set<string>()).add(code));
  }
  return [...byDay]
    .map(([date, codes]) => ({ date, currencies: [...codes].sort() }))
    .sort((left, right) => left.date.localeCompare(right.date));
}

/** `date` less `days` calendar days. */
function daysBefore(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * The ECB's history, looked up by date: the day whose rates were in force on
 * a date (the latest published on or before it, as the radar reads a rate),
 * and which currencies the ECB quoted then (the rule that leaves the rest to
 * the Central Bank of Uzbekistan).
 */
export class EcbHistory {
  readonly #days: readonly EcbDay[];

  /** `days` oldest first, as `parseEcbHistoryCsv` returns them. */
  constructor(days: readonly EcbDay[]) {
    this.#days = days;
  }

  /** Index of the latest day on or before `date`; -1 when none. */
  #onOrBefore(date: string): number {
    let [low, high] = [0, this.#days.length - 1];
    let found = -1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      if ((this.#days[middle]?.date ?? '') <= date) {
        found = middle;
        low = middle + 1;
      } else {
        high = middle - 1;
      }
    }
    return found;
  }

  /**
   * The day in force on `date`, when published within the reference window
   * before it (a weekend, a TARGET holiday); null before 1999 or in a gap.
   */
  dayOn(date: string): EcbDay | null {
    const day = this.#days[this.#onOrBefore(date)];
    return day === undefined || day.date < daysBefore(date, REFERENCE_WINDOW_DAYS) ? null : day;
  }

  /**
   * Every currency the ECB quoted in the reference window up to `date`, with
   * the euro and the dollar it always converts through.
   */
  quotedNear(date: string): ReadonlySet<string> {
    const quoted = new Set(['EUR', 'USD']);
    const since = daysBefore(date, REFERENCE_WINDOW_DAYS);
    for (let index = this.#onOrBefore(date); index >= 0; index -= 1) {
      const day = this.#days[index];
      if (day === undefined || day.date < since) {
        break;
      }
      for (const currency of day.perEuro.keys()) {
        quoted.add(currency);
      }
    }
    return quoted;
  }
}

/** The day's currencies the ECB did not quote then: the central banks' to fill. */
export function notQuotedByEcb(day: NeededDay, ecb: EcbHistory): string[] {
  const quoted = ecb.quotedNear(day.date);
  return day.currencies.filter((currency) => !quoted.has(currency));
}

/** A stored rate: its currency and day. */
export interface RatedDay {
  readonly currency: string;
  readonly date: string;
}

/**
 * Which currencies have a rate the radar would take for a day: one dated
 * within `NEAR_RATE_DAYS` on or before it (the latest on or before is what
 * it reads), from the stored rows and what the batch has added since.
 */
export class RatedDays {
  readonly #dates = new Map<string, Set<string>>();

  constructor(rows: readonly RatedDay[]) {
    for (const row of rows) {
      this.add(row.date, [row.currency]);
    }
  }

  add(date: string, currencies: Iterable<string>): void {
    for (const currency of currencies) {
      this.#dates.set(currency, (this.#dates.get(currency) ?? new Set<string>()).add(date));
    }
  }

  near(currency: string, day: string): boolean {
    const since = daysBefore(day, NEAR_RATE_DAYS);
    return [...(this.#dates.get(currency) ?? [])].some((date) => date >= since && date <= day);
  }
}

/** The first day whose rates the radar could take for any of `days`. */
export function nearFrom(day: string): string {
  return daysBefore(day, NEAR_RATE_DAYS);
}
