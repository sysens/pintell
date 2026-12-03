import type { Executor } from '@pintell/db';
import { contractAwards, fxRates, noticeEstimates, notices } from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { and, between, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';

import { DATABASE } from '../../infra/tokens.js';
import { CBU_SOURCE } from '../ingest/cbu-rates.js';
import type { UsdRate } from '../ingest/ecb-rates.js';
import type { DayCurrency, RatedDay } from './fx-backfill-plan.js';

const dayCurrencySchema = z.object({ day: z.iso.date(), currency: z.string().min(1) });

export abstract class FxBackfillStore {
  /**
   * Every currency a World Bank award's prices or its notice's estimate are
   * in, with the day the radar converts them on, for days after `afterDate`.
   */
  abstract dayCurrencies(afterDate: string | undefined): Promise<DayCurrency[]>;
  /** Of `dates`, those a Central Bank rate is stored on. */
  abstract centralBankDates(dates: readonly string[]): Promise<ReadonlySet<string>>;
  /** Every stored rate of `currencies` dated `from` to `to`, whoever wrote it. */
  abstract ratedBetween(
    currencies: readonly string[],
    from: string,
    to: string,
  ): Promise<RatedDay[]>;
  /**
   * Adds the day's rates `fx_rates` lacks; a stored row is kept whoever wrote
   * it (the daily refresh, the feed's mirror, the ECB). How many were added.
   */
  abstract addMissing(
    date: string,
    rates: readonly UsdRate[],
    source: string,
    fetchedAt: Date,
  ): Promise<number>;
}

@Injectable()
export class DrizzleFxBackfillStore extends FxBackfillStore {
  constructor(@Inject(DATABASE) private readonly db: Executor) {
    super();
  }

  /**
   * The radar's day is the award date, else the notice date (domain radar
   * `award-prices.ts`). The currencies: the award row's, every part of its
   * printed prices (`price_parts`, read leniently: a part without a currency
   * names none) and the estimate's. Distinct pairs, a few thousand.
   */
  async dayCurrencies(afterDate: string | undefined): Promise<DayCurrency[]> {
    const day = sql`coalesce(${contractAwards.awardDate}, ${notices.noticeDate})`;
    const rows = await this.db.execute(sql`
      select distinct ${day}::text as day, part.currency
      from ${contractAwards}
      inner join ${notices} on ${notices.id} = ${contractAwards.noticeId}
      left join ${noticeEstimates} on ${noticeEstimates.noticeId} = ${contractAwards.noticeId}
      cross join lateral (
        select ${contractAwards.currency}
        union all select ${noticeEstimates.currency}::text
        union all select jsonb_path_query(${contractAwards.priceParts}, 'lax $.*[*].currency') #>> '{}'
      ) as part(currency)
      where ${notices.source} = 'worldbank'
        and ${day} is not null
        and part.currency is not null
        and btrim(part.currency) <> ''
        ${afterDate === undefined ? sql`` : sql`and ${day} > ${afterDate}`}
    `);
    return z.array(dayCurrencySchema).parse([...rows]);
  }

  async centralBankDates(dates: readonly string[]): Promise<ReadonlySet<string>> {
    if (dates.length === 0) {
      return new Set();
    }
    const rows = await this.db
      .selectDistinct({ date: fxRates.rateDate })
      .from(fxRates)
      .where(and(eq(fxRates.source, CBU_SOURCE), inArray(fxRates.rateDate, [...dates])));
    return new Set(rows.map((row) => row.date));
  }

  async ratedBetween(currencies: readonly string[], from: string, to: string): Promise<RatedDay[]> {
    if (currencies.length === 0) {
      return [];
    }
    return this.db
      .select({ currency: fxRates.currency, date: fxRates.rateDate })
      .from(fxRates)
      .where(and(inArray(fxRates.currency, [...currencies]), between(fxRates.rateDate, from, to)));
  }

  async addMissing(
    date: string,
    rates: readonly UsdRate[],
    source: string,
    fetchedAt: Date,
  ): Promise<number> {
    if (rates.length === 0) {
      return 0;
    }
    const added = await this.db
      .insert(fxRates)
      .values(
        rates.map((rate) => ({
          currency: rate.currency,
          rateDate: date,
          unitsPerUsd: rate.unitsPerUsd,
          source,
          fetchedAt,
        })),
      )
      .onConflictDoNothing({ target: [fxRates.currency, fxRates.rateDate] })
      .returning({ currency: fxRates.currency });
    return added.length;
  }
}
