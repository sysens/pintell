import type { Database } from '@pintell/db';
import { sanctionsEntries } from '@pintell/db/schema';
import { WORLD_BANK_SANCTIONS } from '@pintell/domain/radar';
import { Inject, Injectable } from '@nestjs/common';
import { count, eq } from 'drizzle-orm';

import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import { DATABASE } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { parseIdbSanctions, type SanctionsRow } from './sanctions-csv.js';
import { parseWorldBankSanctions } from './sanctions-worldbank.js';

/**
 * The IDB's sanctioned firms and individuals (IDB Open Data, CC BY 4.0, which
 * allows commercial reuse with attribution). It carries the cross-debarments
 * of the World Bank, ADB, EBRD and AfDB as well. AIIB's own list is published
 * under a non-commercial licence and is not read here.
 */
export const IDB_SANCTIONS_URL =
  'https://data.iadb.org/files/download/f5022f04-a3f1-4604-a099-5d562e3a0aa5';
export const IDB_SOURCE = 'idb';
/**
 * The World Bank's own list (debarred-firms page, Table 1). The IDB carries a
 * Bank debarment only as a cross-debarment, which applies to debarments over
 * a year: 440 of the Bank's 882 debarments had no IDB row on 4 December 2026.
 */
export const WB_SANCTIONS_URL =
  'https://apigwext.worldbank.org/dvsvc/v1.0/json/APPLICATION/ADOBE_EXPRNCE_MGR/FIRM/SANCTIONED_FIRM';
// shortcut: the public key the debarred-firms page sends from every visitor's browser (December 2026); the feed reads it from the page, do the same here if it rotates.
const WB_SANCTIONS_KEY = 'z9duUaFUiEUYSHs97CU38fcZO7ipOPvm';

interface SanctionsList {
  readonly source: string;
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly parse: (body: string) => SanctionsRow[];
}

const LISTS: readonly SanctionsList[] = [
  {
    source: IDB_SOURCE,
    url: IDB_SANCTIONS_URL,
    headers: { accept: 'text/csv, text/plain' },
    parse: parseIdbSanctions,
  },
  {
    source: WORLD_BANK_SANCTIONS,
    url: WB_SANCTIONS_URL,
    headers: { accept: 'application/json', apikey: WB_SANCTIONS_KEY },
    parse: parseWorldBankSanctions,
  },
];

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
  abstract read(
    url: string,
    headers: Readonly<Record<string, string>>,
    signal: AbortSignal,
  ): Promise<string>;
}

@Injectable()
export class HttpSanctionsFeed extends SanctionsFeed {
  async read(
    url: string,
    headers: Readonly<Record<string, string>>,
    signal: AbortSignal,
  ): Promise<string> {
    const response = await fetch(url, {
      headers,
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
 * Weekly (M3 §5: "haftalik to'liq yuklash"): each list is read whole and
 * replaces its own stored rows, then every organization is screened again. A
 * download that parses to almost nothing keeps last week's copy of that list
 * only; the other is still refreshed, and the job fails afterwards so the
 * failure shows in its log. Used when the worker does not mirror the feed,
 * which refreshes both lists itself (`ref_collect.py`).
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
    const entries: Record<string, number> = {};
    const failures: string[] = [];
    for (const list of LISTS) {
      try {
        entries[list.source] = await this.refresh(list, context.signal);
      } catch (caught) {
        failures.push(caught instanceof Error ? caught.message : String(caught));
      }
    }
    if (Object.keys(entries).length > 0) {
      await this.jobs.enqueue('maintenance', 'screen-organizations', {});
    }
    if (failures.length > 0) {
      throw new Error(failures.join('; '));
    }
    return { entries };
  }

  private async refresh(list: SanctionsList, signal: AbortSignal): Promise<number> {
    const rows = list.parse(await this.feed.read(list.url, list.headers, signal));
    if (rows.length < MIN_ROWS) {
      throw new Error(
        `the ${list.source} list parsed to ${rows.length} rows; the stored list is kept`,
      );
    }
    const stored = await this.store.count(list.source);
    if (rows.length < stored * MIN_KEPT_SHARE) {
      throw new Error(
        `the ${list.source} list shrank from ${stored} to ${rows.length} rows; the stored list is kept`,
      );
    }
    await this.store.replace(list.source, rows, this.clock.now());
    return rows.length;
  }
}
