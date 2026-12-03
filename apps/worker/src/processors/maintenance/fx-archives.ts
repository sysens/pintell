import { setTimeout as delay } from 'node:timers/promises';

import { ensureError } from '@pintell/contracts';
import { Injectable } from '@nestjs/common';

import type { JobContext } from '../../runtime/handler.js';
import { CbuFormatError, CBU_SOURCE, cbuArchiveUrl, parseCbuRates } from '../ingest/cbu-rates.js';
import type { DayRates } from '../ingest/ecb-rates.js';
import { NBT_SOURCE, nbtArchiveUrl, NbtFormatError, parseNbtRates } from '../ingest/nbt-rates.js';
import type { RatesFeed } from '../ingest/rates-feed.js';

/** Between two requests to one archive: these are public web pages, not APIs. */
const ARCHIVE_PAUSE_MS = 1_000;
/** Tries per date before the batch stops; the waits between grow 5 s, 15 s. */
const ATTEMPTS = 3;
const RETRY_PAUSE_MS = 5_000;

/** A central bank's archive that answers one date with every currency it quotes. */
export interface DateArchive {
  /** As the logs and the failure message name it. */
  readonly name: string;
  /** `fx_rates.source` of what it adds. */
  readonly source: string;
  url(date: string): string;
  parse(body: string): DayRates;
  /** The answer was not a rate table: the date is skipped, not retried. */
  unreadable(error: Error): boolean;
}

export const CENTRAL_BANK_OF_UZBEKISTAN: DateArchive = {
  name: 'Central Bank',
  source: CBU_SOURCE,
  url: cbuArchiveUrl,
  parse: parseCbuRates,
  unreadable: (error) => error instanceof CbuFormatError,
};

export const NATIONAL_BANK_OF_TAJIKISTAN: DateArchive = {
  name: 'National Bank of Tajikistan',
  source: NBT_SOURCE,
  url: nbtArchiveUrl,
  parse: parseNbtRates,
  unreadable: (error) => error instanceof NbtFormatError,
};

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

/** Asks the archives, one request a second to each, a failed one tried again. */
export class ArchiveReader {
  readonly #asked = new Set<string>();

  constructor(
    private readonly feed: RatesFeed,
    private readonly pause: Pause,
  ) {}

  /**
   * The archive's rates in force on `date`; null when its answer is not a
   * rate table, or dated after the day asked about (a date before the
   * archive answered with today's). A request that fails is tried again,
   * then stops the batch with the cursor to resume from; so does the job's
   * cancellation (a deploy restarting the worker), said as such.
   */
  async ask(
    archive: DateArchive,
    date: string,
    resumeAfter: string | undefined,
    context: JobContext,
  ): Promise<DayRates | null> {
    const pauseFirst = this.#asked.has(archive.source);
    this.#asked.add(archive.source);
    for (let attempt = 1; ; attempt += 1) {
      try {
        if (attempt > 1 || pauseFirst) {
          const wait = attempt === 1 ? ARCHIVE_PAUSE_MS : RETRY_PAUSE_MS * 3 ** (attempt - 2);
          await this.pause.wait(wait, context.signal);
        }
        const answer = archive.parse(await this.feed.read(archive.url(date), context.signal));
        if (answer.date <= date) {
          return answer;
        }
        context.log.warn({ date, answered: answer.date }, `${archive.name} answered a later day`);
        return null;
      } catch (caught) {
        const error = ensureError(caught);
        if (archive.unreadable(error)) {
          context.log.warn({ err: error, date }, `${archive.name} archive answer not read`);
          return null;
        }
        const resume = resumeAfter === undefined ? 'from the start' : `after ${resumeAfter}`;
        if (context.signal.aborted) {
          throw new Error(`stopped at ${date}, the job was cancelled; resume ${resume}`, {
            cause: caught,
          });
        }
        if (attempt >= ATTEMPTS) {
          throw new Error(`${archive.name} rates for ${date} not read; resume ${resume}`, {
            cause: caught,
          });
        }
        context.log.warn({ err: error, date, attempt }, `${archive.name} archive not reached`);
      }
    }
  }
}
