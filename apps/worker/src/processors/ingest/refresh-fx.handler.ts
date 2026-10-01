import { ensureError } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import { excluded } from '@pintell/db';
import { fxRates } from '@pintell/db/schema';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gte } from 'drizzle-orm';

import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import { DATABASE } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { CBU_DAILY_URL, CBU_SOURCE, parseCbuRates } from './cbu-rates.js';
import {
  ECB_DAILY_URL,
  ECB_HISTORY_URL,
  ECB_SOURCE,
  parseEcbRates,
  toUnitsPerUsd,
  type UsdRate,
} from './ecb-rates.js';

/** The feeds are ~70 kB at most; anything near this cap is not a central bank answering. */
const MAX_FEED_BYTES = 2 * 1024 * 1024;
const FEED_TIMEOUT_MS = 20_000;
/** A currency the ECB quoted this recently is the ECB's; the Central Bank fills only the rest. */
const REFERENCE_WINDOW_DAYS = 14;
const DAY_MS = 86_400_000;

/** Reads a rate feed. Fixed, trusted hosts: plain fetch with a deadline and a size cap. */
export abstract class RatesFeed {
  abstract read(url: string, signal: AbortSignal): Promise<string>;
}

@Injectable()
export class EcbRatesFeed extends RatesFeed {
  async read(url: string, signal: AbortSignal): Promise<string> {
    const response = await fetch(url, {
      headers: { accept: 'application/xml, text/xml, application/json' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(FEED_TIMEOUT_MS)]),
    });
    const host = new URL(url).host;
    if (!response.ok) {
      throw new Error(`${host} answered ${response.status}`);
    }
    const declared = Number(response.headers.get('content-length') ?? '0');
    if (declared > MAX_FEED_BYTES) {
      throw new Error(`${host} feed of ${declared} bytes exceeds the cap`);
    }
    const body = await response.text();
    if (body.length > MAX_FEED_BYTES) {
      throw new Error(`${host} feed exceeds the cap`);
    }
    return body;
  }
}

export abstract class FxRateStore {
  abstract upsert(date: string, rates: readonly UsdRate[], fetchedAt: Date): Promise<void>;
  /** Currencies the ECB published on or after `since` (`YYYY-MM-DD`). */
  abstract referenceCurrencies(since: string): Promise<ReadonlySet<string>>;
  /** Stores a second source's rates; a row another source wrote for that day is kept. */
  abstract fillGaps(
    date: string,
    rates: readonly UsdRate[],
    source: string,
    fetchedAt: Date,
  ): Promise<void>;
}

@Injectable()
export class DrizzleFxRateStore extends FxRateStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async upsert(date: string, rates: readonly UsdRate[], fetchedAt: Date): Promise<void> {
    await this.db
      .insert(fxRates)
      .values(
        rates.map((rate) => ({
          currency: rate.currency,
          rateDate: date,
          unitsPerUsd: rate.unitsPerUsd,
          source: ECB_SOURCE,
          fetchedAt,
        })),
      )
      .onConflictDoUpdate({
        target: [fxRates.currency, fxRates.rateDate],
        set: {
          unitsPerUsd: excluded(fxRates.unitsPerUsd),
          source: excluded(fxRates.source),
          fetchedAt: excluded(fxRates.fetchedAt),
        },
      });
  }

  async referenceCurrencies(since: string): Promise<ReadonlySet<string>> {
    const rows = await this.db
      .selectDistinct({ currency: fxRates.currency })
      .from(fxRates)
      .where(and(eq(fxRates.source, ECB_SOURCE), gte(fxRates.rateDate, since)));
    return new Set(rows.map((row) => row.currency));
  }

  async fillGaps(
    date: string,
    rates: readonly UsdRate[],
    source: string,
    fetchedAt: Date,
  ): Promise<void> {
    if (rates.length === 0) {
      return;
    }
    await this.db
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
      .onConflictDoUpdate({
        target: [fxRates.currency, fxRates.rateDate],
        set: { unitsPerUsd: excluded(fxRates.unitsPerUsd), fetchedAt: excluded(fxRates.fetchedAt) },
        setWhere: eq(fxRates.source, source),
      });
  }
}

/**
 * Daily ECB reference rates into `fx_rates` (R8), then the Central Bank of
 * Uzbekistan's for the currencies the ECB does not quote. A requested past
 * date is read from the ECB's 90-day history (the Central Bank's daily feed
 * only); a date the ECB did not publish (weekend, TARGET holiday) is
 * reported, not guessed. A failed Central Bank read never undoes the ECB's.
 * Stored rates change verdicts in foreign currency, so cached scores are
 * recomputed afterwards.
 */
@Injectable()
export class RefreshFxHandler {
  constructor(
    private readonly feed: RatesFeed,
    private readonly store: FxRateStore,
    private readonly jobs: JobProducer,
    private readonly clock: Clock,
  ) {}

  async handle(payload: JobPayload<'refresh-fx'>, context: JobContext): Promise<JobResult> {
    const url = payload.date === undefined ? ECB_DAILY_URL : ECB_HISTORY_URL;
    const days = parseEcbRates(await this.feed.read(url, context.signal));
    const day =
      payload.date === undefined ? days[0] : days.find((entry) => entry.date === payload.date);
    if (day === undefined) {
      return { stored: 0, reason: 'date_not_published', date: payload.date ?? null };
    }
    const rates = toUnitsPerUsd(day);
    await this.store.upsert(day.date, rates, this.clock.now());
    const cbu = payload.date === undefined ? await this.#centralBank(context) : { stored: 0 };
    let recompute = 'queued';
    try {
      await this.jobs.enqueue(
        'maintenance',
        'recompute-scores',
        {},
        { requestId: context.requestId },
      );
    } catch (caught) {
      // The rates are stored; the scores catch up on the next recompute.
      recompute = 'failed';
      context.log.error(
        { err: ensureError(caught) },
        'could not queue score recompute after FX refresh',
      );
    }
    return { date: day.date, stored: rates.length, cbu, recompute };
  }

  /** The Central Bank's rates for the currencies the ECB has not quoted lately. */
  async #centralBank(context: JobContext): Promise<JobResult> {
    try {
      const day = parseCbuRates(await this.feed.read(CBU_DAILY_URL, context.signal));
      const since = new Date(this.clock.now().getTime() - REFERENCE_WINDOW_DAYS * DAY_MS);
      const reference = await this.store.referenceCurrencies(since.toISOString().slice(0, 10));
      const rates = day.rates.filter((rate) => !reference.has(rate.currency));
      await this.store.fillGaps(day.date, rates, CBU_SOURCE, this.clock.now());
      return { date: day.date, stored: rates.length };
    } catch (caught) {
      const error = ensureError(caught);
      context.log.error({ err: error }, 'Central Bank of Uzbekistan rates not stored');
      return { stored: 0, error: `${error.name}: ${error.message}` };
    }
  }
}
