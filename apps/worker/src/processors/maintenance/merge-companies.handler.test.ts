import type { FirmAlias, FirmAppearance } from '@pintell/domain/tenders';
import { describe, expect, it } from 'vitest';

import { FixedClock, RecordingCacheTags, testContext } from '../../testing/fakes.js';
import { FirmStore, MergeCompaniesHandler } from './merge-companies.handler.js';

class MemoryFirmStore extends FirmStore {
  readonly writes: { aliases: readonly FirmAlias[]; at: Date }[] = [];

  constructor(
    private readonly spellings: readonly FirmAppearance[],
    private stored: readonly FirmAlias[] = [],
  ) {
    super();
  }

  appearances(): Promise<FirmAppearance[]> {
    return Promise.resolve([...this.spellings]);
  }

  aliases(): Promise<FirmAlias[]> {
    return Promise.resolve([...this.stored]);
  }

  replace(aliases: readonly FirmAlias[], at: Date): Promise<void> {
    this.writes.push({ aliases, at });
    this.stored = aliases;
    return Promise.resolve();
  }
}

const NOW = new Date('2026-12-02T05:07:00.000Z');
const CONTEXT = testContext({ queue: 'maintenance', name: 'merge-companies' });

const ADAY: readonly FirmAppearance[] = [
  { nameKey: 'aday group insaat', name: 'ADAY GROUP INSAAT', country: 'Turkey', rows: 29 },
  { nameKey: 'aday grup insaat', name: 'ADAY GRUP İNŞAAT', country: 'Turkiye', rows: 21 },
  { nameKey: 'kpmg llc', name: 'KPMG LLC', country: 'Belarus', rows: 2 },
  { nameKey: 'kpmg sa', name: 'KPMG SA', country: 'Morocco', rows: 1 },
];

function handler(store: FirmStore, cache = new RecordingCacheTags()): MergeCompaniesHandler {
  return new MergeCompaniesHandler(store, new FixedClock(NOW), cache);
}

describe('MergeCompaniesHandler', () => {
  it('writes the firms the stored spellings make and retires the company caches', async () => {
    const store = new MemoryFirmStore(ADAY);
    const cache = new RecordingCacheTags();
    const result = await handler(store, cache).handle({}, CONTEXT);
    expect(store.writes).toEqual([
      { aliases: [{ nameKey: 'aday grup insaat', firmKey: 'aday group insaat' }], at: NOW },
    ]);
    expect(cache.bumped).toEqual(['tenders']);
    expect(result).toEqual({ spellings: 4, aliases: 1, firms: 1, changed: true });
  });

  it('writes nothing and keeps the caches when the firms did not change', async () => {
    const store = new MemoryFirmStore(ADAY, [
      { nameKey: 'aday grup insaat', firmKey: 'aday group insaat' },
    ]);
    const cache = new RecordingCacheTags();
    const result = await handler(store, cache).handle({}, CONTEXT);
    expect(store.writes).toEqual([]);
    expect(cache.bumped).toEqual([]);
    expect(result).toMatchObject({ changed: false });
  });

  it('empties the table when the spellings that made a firm are gone', async () => {
    const store = new MemoryFirmStore(ADAY.slice(2), [
      { nameKey: 'aday grup insaat', firmKey: 'aday group insaat' },
    ]);
    await handler(store).handle({}, CONTEXT);
    expect(store.writes).toEqual([{ aliases: [], at: NOW }]);
  });
});
