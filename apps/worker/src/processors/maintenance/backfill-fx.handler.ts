import type { JobPayload } from '@pintell/jobs';
import { Injectable } from '@nestjs/common';

import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { CBU_SOURCE } from '../ingest/cbu-rates.js';
import { ECB_FULL_HISTORY_URL, ecbHistoryCsv, parseEcbHistoryCsv } from '../ingest/ecb-history.js';
import { type DayRates, ECB_SOURCE, type EcbDay, toUnitsPerUsd } from '../ingest/ecb-rates.js';
import { NBT_SOURCE } from '../ingest/nbt-rates.js';
import { RatesFeed } from '../ingest/rates-feed.js';
import {
  ArchiveReader,
  CENTRAL_BANK_OF_UZBEKISTAN,
  NATIONAL_BANK_OF_TAJIKISTAN,
  Pause,
} from './fx-archives.js';
import {
  EcbHistory,
  type NeededDay,
  nearFrom,
  neededDays,
  notQuotedByEcb,
  RatedDays,
} from './fx-backfill-plan.js';
import { FxBackfillStore } from './fx-backfill-store.js';

/**
 * Historical rates for the days the radar converts World Bank award prices
 * on (docs/RADAR.md, "Data"). Each batch reads the ECB's whole history once
 * and stores the day in force on each of its days; then asks the Central
 * Bank of Uzbekistan, one date a second, about the days priced in a currency
 * the ECB did not quote then (the soum, the tenge, the som), unless a
 * Central Bank rate is stored on that very date already; then the National
 * Bank of Tajikistan for what still has no rate within a week (the som
 * before September 2017, the dram, the afghani). Only rows `fx_rates` lacks
 * are added: a stored rate, the ECB's above all, is never changed. An answer
 * that is not a rate table skips the date; a bank it cannot reach stops the
 * batch with the cursor to resume from.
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
    const banks = await this.#centralBanks(batch, ecb, now, payload.afterDate, context);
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
      cbu: banks.cbu,
      nbt: banks.nbt,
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

  /**
   * The central banks, day by day: the Central Bank of Uzbekistan for a day
   * with a currency the ECB did not quote (unless one of its rates is stored
   * on that date), then the National Bank of Tajikistan for the currencies
   * still without a rate the radar would take (`RatedDays`), and only those.
   * The ECB's currencies are never stored from either.
   */
  async #centralBanks(
    batch: readonly NeededDay[],
    ecb: EcbHistory,
    now: Date,
    afterDate: string | undefined,
    context: JobContext,
  ): Promise<{ readonly cbu: JobResult; readonly nbt: JobResult }> {
    const wanted = batch.flatMap((day) => {
      const currencies = notQuotedByEcb(day, ecb);
      return currencies.length === 0 ? [] : [{ day, currencies }];
    });
    const first = wanted[0]?.day.date;
    const last = wanted.at(-1)?.day.date;
    if (first === undefined || last === undefined) {
      return { cbu: { days: 0 }, nbt: { days: 0 } };
    }
    const stored = await this.store.centralBankDates(wanted.map(({ day }) => day.date));
    const codes = [...new Set(wanted.flatMap(({ currencies }) => currencies))];
    const rated = new RatedDays(await this.store.ratedBetween(codes, nearFrom(first), last));
    const reader = new ArchiveReader(this.feed, this.pause);
    const cbu = { days: wanted.length, stored: stored.size, asked: 0, added: 0, unreadable: 0 };
    const nbt = { days: 0, asked: 0, added: 0, unreadable: 0 };
    const answered = new Set<string>();
    for (const { day, currencies } of wanted) {
      const resumeAfter = batch[batch.indexOf(day) - 1]?.date ?? afterDate;
      if (!stored.has(day.date)) {
        cbu.asked += 1;
        const answer = await reader.ask(CENTRAL_BANK_OF_UZBEKISTAN, day.date, resumeAfter, context);
        if (answer === null) {
          cbu.unreadable += 1;
        } else if (!answered.has(answer.date)) {
          answered.add(answer.date);
          cbu.added += await this.#fill(answer, ecb, CBU_SOURCE, null, rated, now);
        }
      }
      const missing = currencies.filter((currency) => !rated.near(currency, day.date));
      if (missing.length > 0) {
        nbt.days += 1;
        nbt.asked += 1;
        const answer = await reader.ask(
          NATIONAL_BANK_OF_TAJIKISTAN,
          day.date,
          resumeAfter,
          context,
        );
        if (answer === null) {
          nbt.unreadable += 1;
        } else {
          nbt.added += await this.#fill(answer, ecb, NBT_SOURCE, missing, rated, now);
        }
      }
    }
    return { cbu, nbt };
  }

  /**
   * Adds a central bank's answer: every currency the ECB did not quote near
   * its date, or only `only` of them. What it holds counts as rated after.
   */
  async #fill(
    answer: DayRates,
    ecb: EcbHistory,
    source: string,
    only: readonly string[] | null,
    rated: RatedDays,
    now: Date,
  ): Promise<number> {
    const quoted = ecb.quotedNear(answer.date);
    const rates = answer.rates.filter(
      (rate) => !quoted.has(rate.currency) && (only === null || only.includes(rate.currency)),
    );
    rated.add(
      answer.date,
      rates.map((rate) => rate.currency),
    );
    return this.store.addMissing(answer.date, rates, source, now);
  }
}
