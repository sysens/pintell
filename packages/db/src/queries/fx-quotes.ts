import { sql } from 'drizzle-orm';

import type { Executor } from '../client.js';
import { fxRates } from '../schema/ingest.js';

/** The newest stored rate of one currency: units per US dollar, and the day it was published. */
export interface StoredFxQuote {
  readonly unitsPerUsd: number;
  /** `YYYY-MM-DD`. */
  readonly date: string;
}

/**
 * The newest rate per currency from `fx_rates`, whichever source published it
 * (the ECB, or the Central Bank of Uzbekistan for the currencies the ECB does
 * not quote). Read the same way by the API's live assessment and the worker's
 * cached scores, so the two cannot convert differently; the caller decides
 * how old a rate may be (`datedFxRates`).
 */
export async function latestFxQuotes(db: Executor): Promise<Record<string, StoredFxQuote>> {
  const rows = await db
    .selectDistinctOn([fxRates.currency], {
      currency: fxRates.currency,
      unitsPerUsd: fxRates.unitsPerUsd,
      rateDate: fxRates.rateDate,
    })
    .from(fxRates)
    .orderBy(fxRates.currency, sql`${fxRates.rateDate} desc`);
  const quotes: Record<string, StoredFxQuote> = {};
  for (const row of rows) {
    const rate = Number(row.unitsPerUsd);
    if (Number.isFinite(rate) && rate > 0) {
      quotes[row.currency] = { unitsPerUsd: rate, date: row.rateDate };
    }
  }
  return quotes;
}
