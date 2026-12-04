import { describe, expect, it } from 'vitest';

import { FixedClock, RecordingJobProducer, testContext } from '../../testing/fakes.js';
import {
  IDB_SANCTIONS_URL,
  RefreshSanctionsHandler,
  SanctionsFeed,
  SanctionsStore,
  WB_SANCTIONS_URL,
} from './refresh-sanctions.handler.js';
import type { SanctionsRow } from './sanctions-csv.js';

const HEADER = 'Title,Entity,Nationality,Country,From,To,Source,Other Name';
const context = testContext({ queue: 'ingest', name: 'refresh-sanctions' });
const now = new Date('2026-10-04T02:28:00Z');

function idbList(rows: number): string {
  const lines = Array.from(
    { length: rows },
    (_, index) => `Firm ${String(index)} Ltd,Firm,UZ,UZ,2020-01-01,,World Bank,`,
  );
  return [HEADER, ...lines].join('\n');
}

function wbList(rows: number): string {
  const entries = Array.from({ length: rows }, (_, index) => ({
    SUPP_ID: index,
    SUPP_NAME: `BANK FIRM ${String(index)} LLC`,
    ELIG_STAT: 'DEBARRED',
    DEBAR_FROM_DATE: '2025-12-10',
    DEBAR_TO_DATE: '2026-12-09',
  }));
  return JSON.stringify({ response: { ZPROCSUPP: entries } });
}

class FixedFeed extends SanctionsFeed {
  readonly asked: { url: string; headers: Readonly<Record<string, string>> }[] = [];
  constructor(private readonly bodies: Readonly<Record<string, string>>) {
    super();
  }
  read(url: string, headers: Readonly<Record<string, string>>): Promise<string> {
    this.asked.push({ url, headers });
    const body = this.bodies[url];
    return body === undefined ? Promise.reject(new Error('down')) : Promise.resolve(body);
  }
}

class MemorySanctions extends SanctionsStore {
  readonly replaced = new Map<string, SanctionsRow[]>();
  constructor(private readonly stored: Readonly<Record<string, number>>) {
    super();
  }
  count(source: string): Promise<number> {
    return Promise.resolve(this.stored[source] ?? 0);
  }
  replace(source: string, rows: readonly SanctionsRow[]): Promise<void> {
    this.replaced.set(source, [...rows]);
    return Promise.resolve();
  }
}

function setup(bodies: Readonly<Record<string, string>>, stored: Readonly<Record<string, number>>) {
  const store = new MemorySanctions(stored);
  const jobs = new RecordingJobProducer();
  const feed = new FixedFeed(bodies);
  const handler = new RefreshSanctionsHandler(feed, store, jobs, new FixedClock(now));
  return { store, jobs, feed, handler };
}

describe('RefreshSanctionsHandler', () => {
  it('replaces each list and screens everyone again', async () => {
    const { store, jobs, feed, handler } = setup(
      { [IDB_SANCTIONS_URL]: idbList(150), [WB_SANCTIONS_URL]: wbList(120) },
      { idb: 140 },
    );
    await expect(handler.handle(context)).resolves.toEqual({
      entries: { idb: 150, worldbank: 120 },
    });
    expect(store.replaced.get('idb')).toHaveLength(150);
    expect(store.replaced.get('worldbank')?.[0]).toMatchObject({
      name: 'BANK FIRM 0 LLC',
      sanctionedBy: 'World Bank',
      untilDate: '2026-12-09',
    });
    expect(feed.asked.find((call) => call.url === WB_SANCTIONS_URL)?.headers).toHaveProperty(
      'apikey',
    );
    expect(jobs.calls.map((call) => call.name)).toEqual(['screen-organizations']);
  });

  it('keeps last week’s copy of a list that parses to almost nothing, and still refreshes the other', async () => {
    const { store, jobs, handler } = setup(
      { [IDB_SANCTIONS_URL]: idbList(20), [WB_SANCTIONS_URL]: wbList(120) },
      {},
    );
    await expect(handler.handle(context)).rejects.toThrow(
      'the idb list parsed to 20 rows; the stored list is kept',
    );
    expect(store.replaced.has('idb')).toBe(false);
    expect(store.replaced.get('worldbank')).toHaveLength(120);
    expect(jobs.calls.map((call) => call.name)).toEqual(['screen-organizations']);
  });

  it('keeps a list that lost more than a fifth of it, judged against its own stored rows', async () => {
    const { store, jobs, handler } = setup(
      { [IDB_SANCTIONS_URL]: idbList(150), [WB_SANCTIONS_URL]: wbList(150) },
      { idb: 140, worldbank: 400 },
    );
    await expect(handler.handle(context)).rejects.toThrow(
      'the worldbank list shrank from 400 to 150',
    );
    expect(store.replaced.has('worldbank')).toBe(false);
    expect(store.replaced.get('idb')).toHaveLength(150);
    expect(jobs.calls).toHaveLength(1);
  });

  it('screens nobody again when no list could be read', async () => {
    const { store, jobs, handler } = setup({}, {});
    await expect(handler.handle(context)).rejects.toThrow('down; down');
    expect(store.replaced.size).toBe(0);
    expect(jobs.calls).toEqual([]);
  });
});
