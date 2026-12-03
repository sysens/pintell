import { setTimeout as delay } from 'node:timers/promises';

import { ensureError } from '@pintell/contracts';
import type { JobPayload } from '@pintell/jobs';
import { Injectable } from '@nestjs/common';

import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import {
  type CbuDay,
  CbuFormatError,
  CBU_SOURCE,
  cbuArchiveUrl,
  parseCbuRates,
} from '../ingest/cbu-rates.js';
import { ECB_FULL_HISTORY_URL, ecbHistoryCsv, parseEcbHistoryCsv } from '../ingest/ecb-history.js';
import { ECB_SOURCE, type EcbDay, toUnitsPerUsd } from '../ingest/ecb-rates.js';
import { RatesFeed } from '../ingest/rates-feed.js';
import { EcbHistory, type NeededDay, neededDays, needsCentralBank } from './fx-backfill-plan.js';
import { FxBackfillStore } from './fx-backfill-store.js';

/** Between two Central Bank requests: its archive is a public web page, not an API. */
const CBU_PAUSE_MS = 1_000;
/** Tries per date before the batch stops; the waits between grow 5 s, 15 s. */
const CBU_ATTEMPTS = 3;
const RETRY_PAUSE_MS = 5_000;

/** Waits between requests; a test waits for nothing. */
export abstract class Pause {
  abstract wait(ms: number, signal: AbortSignal): Promise<void>;
}

@Injectable()
export class TimerPause extends Pause {
  async wait(ms: number, signal: AbortSignal): Promise<void> {
    await delay(ms, undefined, { signal });
  }
}

/**
 * Historical rates for the days the radar converts World Bank award prices
 * on (docs/RADAR.md, "Data"). Each batch reads the ECB's whole history once
 * and stores the day in force on each of its days; then asks the Central
 * Bank of Uzbekistan, one date a second, about the days priced in a currency
 * the ECB did not quote then (the soum, the tenge, the som), unless a
 * Central Bank rate is stored on that very date already. Only rows
 * `fx_rates` lacks are added: a stored rate, the ECB's above all, is never
 * changed. A Central Bank answer it cannot read skips the date; one it
 * cannot reach stops the batch with the cursor to resume from.
 */
@Injectable()
export class BackfillFxHandler {
  constructor(
    private readonly feed: RatesFeed,
    private readonly store: FxBackfillStore,
    private readonly jobs: JobProducer,
    private readonly clock: Clock,
    private readonly pause: Pause,
  ) {}

  async handle(payload: JobPayload<'backfill-fx'>, context: JobContext): Promise<JobResult> {
    const pending = neededDays(await this.store.dayCurrencies(payload.afterDate));
    const batch = pending.slice(0, payload.limit);
    const last = batch.at(-1);
    if (last === undefined) {
      return { days: 0, continued: false };
    }
    const zip = await this.feed.readBytes(ECB_FULL_HISTORY_URL, context.signal);
    const ecb = new EcbHistory(parseEcbHistoryCsv(ecbHistoryCsv(zip)));
    const now = this.clock.now();
    const ecbResult = await this.#ecb(batch, ecb, now);
    const cbuResult = await this.#centralBank(batch, ecb, now, payload.afterDate, context);
    const remaining = pending.length - batch.length;
    const continued = payload.continueUntilDone && remaining > 0;
    if (continued) {
      await this.jobs.enqueue(
        'maintenance',
        'backfill-fx',
        { afterDate: last.date, limit: payload.limit, continueUntilDone: true },
        { requestId: context.requestId },
      );
    }
    return {
      from: batch[0]?.date ?? last.date,
      to: last.date,
      days: batch.length,
      ecb: ecbResult,
      cbu: cbuResult,
      remaining,
      continued,
    };
  }

  /** The ECB day in force on each date, every currency of it. */
  async #ecb(batch: readonly NeededDay[], ecb: EcbHistory, now: Date): Promise<JobResult> {
    const days = new Map<string, EcbDay>();
    let none = 0;
    for (const needed of batch) {
      const day = ecb.dayOn(needed.date);
      if (day === null) {
        none += 1;
      } else {
        days.set(day.date, day);
      }
    }
    let added = 0;
    for (const day of days.values()) {
      added += await this.store.addMissing(day.date, toUnitsPerUsd(day), ECB_SOURCE, now);
    }
    return { days: days.size, added, none };
  }

  async #centralBank(
    batch: readonly NeededDay[],
    ecb: EcbHistory,
    now: Date,
    afterDate: string | undefined,
    context: JobContext,
  ): Promise<JobResult> {
    const wanted = batch.filter((day) => needsCentralBank(day, ecb));
    const stored = await this.store.centralBankDates(wanted.map((day) => day.date));
    const answered = new Set<string>();
    let [asked, added, unreadable] = [0, 0, 0];
    for (const day of wanted) {
      if (stored.has(day.date)) {
        continue;
      }
      const resumeAfter = batch[batch.indexOf(day) - 1]?.date ?? afterDate;
      const answer = await this.#ask(day.date, asked > 0, resumeAfter, context);
      asked += 1;
      if (answer === null) {
        unreadable += 1;
        continue;
      }
      if (answered.has(answer.date)) {
        continue;
      }
      answered.add(answer.date);
      // The ECB's currencies are the ECB's, on the Central Bank's day too.
      const quoted = ecb.quotedNear(answer.date);
      const rates = answer.rates.filter((rate) => !quoted.has(rate.currency));
      added += await this.store.addMissing(answer.date, rates, CBU_SOURCE, now);
    }
    return { days: wanted.length, stored: stored.size, asked, added, unreadable };
  }

  /**
   * The Central Bank's rates in force on `date`; null when its answer is not
   * a rate table, or dated after the day asked about. A request that fails
   * is tried again, then stops the batch; so does the job's cancellation (a
   * deploy restarting the worker), said as such.
   */
  async #ask(
    date: string,
    pauseFirst: boolean,
    resumeAfter: string | undefined,
    context: JobContext,
  ): Promise<CbuDay | null> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        if (attempt > 1 || pauseFirst) {
          const wait = attempt === 1 ? CBU_PAUSE_MS : RETRY_PAUSE_MS * 3 ** (attempt - 2);
          await this.pause.wait(wait, context.signal);
        }
        const answer = parseCbuRates(await this.feed.read(cbuArchiveUrl(date), context.signal));
        if (answer.date <= date) {
          return answer;
        }
        context.log.warn({ date, answered: answer.date }, 'Central Bank answered a later day');
        return null;
      } catch (caught) {
        const error = ensureError(caught);
        if (error instanceof CbuFormatError) {
          context.log.warn({ err: error, date }, 'Central Bank archive answer not read');
          return null;
        }
        const resume = resumeAfter === undefined ? 'from the start' : `after ${resumeAfter}`;
        if (context.signal.aborted) {
          throw new Error(`stopped at ${date}, the job was cancelled; resume ${resume}`, {
            cause: caught,
          });
        }
        if (attempt >= CBU_ATTEMPTS) {
          throw new Error(`Central Bank rates for ${date} not read; resume ${resume}`, {
            cause: caught,
          });
        }
        context.log.warn({ err: error, date, attempt }, 'Central Bank archive not reached');
      }
    }
  }
}
