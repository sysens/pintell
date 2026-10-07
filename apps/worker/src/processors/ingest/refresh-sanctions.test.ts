import { describe, expect, it } from 'vitest';

import { FixedClock, RecordingJobProducer, testContext } from '../../testing/fakes.js';
import {
  IDB_SOURCE,
  RefreshSanctionsHandler,
  SanctionsFeed,
  SanctionsStore,
} from './refresh-sanctions.handler.js';
import type { SanctionsRow } from './sanctions-csv.js';

const HEADER = 'Title,Entity,Nationality,Country,From,To,Source,Other Name';
const context = testContext({ queue: 'ingest', name: 'refresh-sanctions' });
const now = new Date('2026-10-04T02:28:00Z');

function list(rows: number): string {
  const lines = Array.from(
    { length: rows },
    (_, index) => `Firm ${String(index)} Ltd,Firm,UZ,UZ,2020-01-01,,World Bank,`,
  );
  return [HEADER, ...lines].join('\n');
}

class FixedFeed extends SanctionsFeed {
  constructor(private readonly text: string) {
    super();
  }
  read(): Promise<string> {
    return Promise.resolve(this.text);
  }
}

class MemorySanctions extends SanctionsStore {
  replaced: SanctionsRow[] | null = null;
  constructor(private readonly stored: number) {
    super();
  }
  count(): Promise<number> {
    return Promise.resolve(this.stored);
  }
  replace(_source: string, rows: readonly SanctionsRow[]): Promise<void> {
    this.replaced = [...rows];
    return Promise.resolve();
  }
}

function setup(text: string, stored: number) {
  const store = new MemorySanctions(stored);
  const jobs = new RecordingJobProducer();
  const handler = new RefreshSanctionsHandler(
    new FixedFeed(text),
    store,
    jobs,
    new FixedClock(now),
  );
  return { store, jobs, handler };
}

describe('RefreshSanctionsHandler', () => {
  it('replaces the stored list and screens everyone again', async () => {
    const { store, jobs, handler } = setup(list(150), 140);
    await expect(handler.handle(context)).resolves.toEqual({ source: IDB_SOURCE, entries: 150 });
    expect(store.replaced).toHaveLength(150);
    expect(jobs.calls.map((call) => call.name)).toEqual(['screen-organizations']);
  });

  it('keeps last week’s list when the download parses to almost nothing', async () => {
    const { store, jobs, handler } = setup(list(20), 0);
    await expect(handler.handle(context)).rejects.toThrow('the stored list is kept');
    expect(store.replaced).toBeNull();
    expect(jobs.calls).toEqual([]);
  });

  it('keeps last week’s list when the new one lost more than a fifth of it', async () => {
    const { store, handler } = setup(list(150), 400);
    await expect(handler.handle(context)).rejects.toThrow('shrank from 400 to 150');
    expect(store.replaced).toBeNull();
  });
});
