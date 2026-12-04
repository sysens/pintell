import { nameScreeningSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { STUB_DATABASE } from '../member/testing/stubs.js';
import { CompanyRadarRepository, type SanctionListRow } from './company-radar.repository.js';
import { NameScreeningService } from './name-screening.service.js';

const row = (overrides: Partial<SanctionListRow> & Pick<SanctionListRow, 'id' | 'name'>) => ({
  nameKey: overrides.name.toLowerCase(),
  aliases: [],
  source: 'idb',
  sanctionedBy: 'IDB',
  country: null,
  nationality: null,
  practice: 'Fraud',
  from: '2025-12-10',
  until: '2026-12-09',
  fetchedAt: new Date('2026-12-01T06:00:00Z'),
  ...overrides,
});

/** Cosmos on both lists (the Bank's own and the IDB's), Royal Dizayn on the IDB's only. */
const LIST: SanctionListRow[] = [
  row({ id: 'wb-cosmos', name: 'COSMOS YATIRIM HOLDING A.S.', source: 'worldbank' }),
  row({
    id: 'idb-cosmos',
    name: 'COSMOS YATIRIM HOLDING A.S.',
    sanctionedBy: 'WBG cross debarment',
  }),
  row({
    id: 'idb-royal',
    name: 'Royal Dizayn Loyiha (TIN No. 300898378)',
    country: 'Uzbekistan',
    from: '2019-07-22',
    until: null,
  }),
];

class FakeList extends CompanyRadarRepository {
  constructor(private readonly rows: SanctionListRow[]) {
    super(STUB_DATABASE);
  }

  override sanctionList(): ReturnType<CompanyRadarRepository['sanctionList']> {
    return Promise.resolve({ rows: this.rows, mirror: null });
  }
}

const NOW = new Date('2026-12-04T10:00:00Z');

describe('NameScreeningService', () => {
  it('matches typed names on both lists, each linking the list it is on', async () => {
    const service = new NameScreeningService(new FakeList(LIST));
    const result = await service.screen(
      [
        { name: 'Cosmos Yatırım Holding Anonim Şirketi', country: null },
        { name: 'Royal Dizayn Loyiha', country: 'Uzbekistan' },
        { name: 'Clean Water Partners', country: null },
        { name: 'AO', country: null },
      ],
      NOW,
    );
    expect(nameScreeningSchema.parse(result)).toEqual(result);
    if (result.state !== 'ready') {
      throw new Error('expected a ready screening');
    }
    expect(result.checkedAt).toBe('2026-12-01T06:00:00.000Z');
    const [cosmos, royal, clean, short] = result.names;
    // Turkish spelling of the listed firm: the same core name, for a person to check.
    expect(cosmos?.matches.map((match) => [match.source, match.match])).toEqual([
      ['worldbank', 'similar'],
      ['idb', 'similar'],
    ]);
    expect(cosmos?.matches[0]?.url).toContain('worldbank.org');
    expect(cosmos?.matches[1]?.url).toContain('iadb.org');
    expect(royal?.matches).toEqual([
      expect.objectContaining({
        listed: 'Royal Dizayn Loyiha (TIN No. 300898378)',
        match: 'exact',
        sameCountry: true,
        activeToday: true,
        until: null,
      }),
    ]);
    expect(clean).toEqual({ name: 'Clean Water Partners', screened: true, matches: [] });
    expect(short).toEqual({ name: 'AO', screened: false, matches: [] });
  });

  it('screens nobody against a stale or missing list, so no name reads as clear', async () => {
    const stale = LIST.map((entry) => ({ ...entry, fetchedAt: new Date('2026-11-10T06:00:00Z') }));
    await expect(
      new NameScreeningService(new FakeList(stale)).screen(
        [{ name: 'Cosmos', country: null }],
        NOW,
      ),
    ).resolves.toEqual({
      state: 'not_checked',
      reason: 'stale_sanctions_list',
      checkedAt: '2026-11-10T06:00:00.000Z',
    });
    await expect(
      new NameScreeningService(new FakeList([])).screen([{ name: 'Cosmos', country: null }], NOW),
    ).resolves.toEqual({ state: 'not_checked', reason: 'no_sanctions_list', checkedAt: null });
  });
});
