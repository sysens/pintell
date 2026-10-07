import type { Database } from '@pintell/db';
import { sanctionsEntries } from '@pintell/db/schema';
import { Inject, Injectable } from '@nestjs/common';
import { count, eq } from 'drizzle-orm';

import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import { DATABASE } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { parseIdbSanctions, type SanctionsRow } from './sanctions-csv.js';

/**
 * The IDB's sanctioned firms and individuals (IDB Open Data, CC BY 4.0, which
 * allows commercial reuse with attribution). It carries the cross-debarments
 * of the World Bank, ADB, EBRD and AfDB as well. AIIB's own list is published
 * under a non-commercial licence and is not read here.
 */
export const IDB_SANCTIONS_URL =
  'https://data.iadb.org/files/download/f5022f04-a3f1-4604-a099-5d562e3a0aa5';
export const IDB_SOURCE = 'idb';

const MAX_FEED_BYTES = 10 * 1024 * 1024;
const FEED_TIMEOUT_MS = 60_000;
/** Fewer rows than this is a broken download, not a list the banks emptied. */
const MIN_ROWS = 100;
/**
 * A list that lost more than a fifth of its entries in a week is more likely a
 * truncated or changed file than mass delisting: the stored one is kept and
 * the failure shows in the job log.
 */
const MIN_KEPT_SHARE = 0.8;
const INSERT_CHUNK = 500;

/** Reads a published list. One fixed, trusted host: plain fetch with a deadline and a cap. */
export abstract class SanctionsFeed {
  abstract read(url: string, signal: AbortSignal): Promise<string>;
}

@Injectable()
export class HttpSanctionsFeed extends SanctionsFeed {
  async read(url: string, signal: AbortSignal): Promise<string> {
    const response = await fetch(url, {
      headers: { accept: 'text/csv, text/plain' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(FEED_TIMEOUT_MS)]),
    });
    if (!response.ok) {
      throw new Error(`${new URL(url).host} answered ${response.status}`);
    }
    const declared = Number(response.headers.get('content-length') ?? 0);
    if (declared > MAX_FEED_BYTES) {
      throw new Error('the sanctions list exceeds the size cap');
    }
    const body = await response.text();
    if (body.length > MAX_FEED_BYTES) {
      throw new Error('the sanctions list exceeds the size cap');
    }
    return body;
  }
}

export abstract class SanctionsStore {
  /** How many entries of one source are stored now. */
  abstract count(source: string): Promise<number>;
  /** Replaces every entry of one source in one transaction. */
  abstract replace(source: string, rows: readonly SanctionsRow[], fetchedAt: Date): Promise<void>;
}

@Injectable()
export class DrizzleSanctionsStore extends SanctionsStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  async count(source: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(sanctionsEntries)
      .where(eq(sanctionsEntries.source, source));
    return row?.total ?? 0;
  }

  async replace(source: string, rows: readonly SanctionsRow[], fetchedAt: Date): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.delete(sanctionsEntries).where(eq(sanctionsEntries.source, source));
      for (let start = 0; start < rows.length; start += INSERT_CHUNK) {
        await tx
          .insert(sanctionsEntries)
          .values(
            rows.slice(start, start + INSERT_CHUNK).map((row) => ({ ...row, source, fetchedAt })),
          );
      }
    });
  }
}

/**
 * Weekly (M3 §5: "haftalik to'liq yuklash"): the list is read whole and
 * replaces the stored one, then every organization is screened again. A
 * download that parses to almost nothing keeps last week's list.
 */
@Injectable()
export class RefreshSanctionsHandler {
  constructor(
    private readonly feed: SanctionsFeed,
    private readonly store: SanctionsStore,
    private readonly jobs: JobProducer,
    private readonly clock: Clock,
  ) {}

  async handle(context: JobContext): Promise<JobResult> {
    const rows = parseIdbSanctions(await this.feed.read(IDB_SANCTIONS_URL, context.signal));
    if (rows.length < MIN_ROWS) {
      throw new Error(`the IDB list parsed to ${rows.length} rows; the stored list is kept`);
    }
    const stored = await this.store.count(IDB_SOURCE);
    if (rows.length < stored * MIN_KEPT_SHARE) {
      throw new Error(
        `the IDB list shrank from ${stored} to ${rows.length} rows; the stored list is kept`,
      );
    }
    await this.store.replace(IDB_SOURCE, rows, this.clock.now());
    await this.jobs.enqueue('maintenance', 'screen-organizations', {});
    return { source: IDB_SOURCE, entries: rows.length };
  }
}
