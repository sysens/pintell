import type { SanctionsEntry } from '@pintell/domain/compliance';
import { describe, expect, it } from 'vitest';

import { FixedClock } from '../../testing/fakes.js';
import {
  type ScreenedOrganization,
  ScreeningStore,
  type ScreeningWrite,
  ScreenOrganizationsHandler,
} from '../maintenance/screen-organizations.handler.js';
import { csvRecords, parseIdbSanctions } from './sanctions-csv.js';

const HEADER =
  'Title,Entity,Nationality,Country,From,To,Prohibited Practice,Source,Tipo de sancion del BID,IDB Sanction Source,Other Name';

describe('parseIdbSanctions', () => {
  it('reads quoted fields, an ongoing sanction and aliases by the header', () => {
    const csv = [
      `\uFEFF${HEADER}`,
      'Navoi Muhandislik LLC,Firm,Uzbekistan," Uzbekistan",2021-03-01T00:00,Ongoing," Fraud, Collusion",World Bank,Cross-debarment,WB,Navoiy Muhandislik MChJ',
      '"Acme ""Roads"" S.A.",Firm,Peru,Peru,2015-01-10T00:00,2020-01-10T00:00,Fraud,IDB,Debarment,SCOM,',
      ',Firm,Peru,Peru,,,,,,,',
    ].join('\r\n');
    expect(parseIdbSanctions(csv)).toEqual([
      {
        name: 'Navoi Muhandislik LLC',
        nameKey: 'navoi muhandislik',
        aliases: ['Navoiy Muhandislik MChJ'],
        entityKind: 'Firm',
        nationality: 'Uzbekistan',
        country: 'Uzbekistan',
        sanctionedBy: 'World Bank',
        practice: 'Fraud, Collusion',
        fromDate: '2021-03-01',
        untilDate: null,
      },
      expect.objectContaining({ name: 'Acme "Roads" S.A.', untilDate: '2020-01-10' }),
    ]);
  });

  it('keeps a line break inside a quoted field in its record', () => {
    expect(csvRecords('a,"b\nc"\nd,e')).toEqual([
      ['a', 'b\nc'],
      ['d', 'e'],
    ]);
  });
});

class MemoryScreening extends ScreeningStore {
  saved: ScreeningWrite[] = [];
  constructor(
    private readonly list: SanctionsEntry[],
    private readonly orgs: ScreenedOrganization[],
    private readonly fetchedAt: Date | null = new Date('2026-10-04T02:28:00Z'),
  ) {
    super();
  }
  entries(): Promise<SanctionsEntry[]> {
    return Promise.resolve(this.list);
  }
  listFetchedAt(): Promise<Date | null> {
    return Promise.resolve(this.list.length === 0 ? null : this.fetchedAt);
  }
  organizations(): Promise<ScreenedOrganization[]> {
    return Promise.resolve(this.orgs);
  }
  save(rows: readonly ScreeningWrite[]): Promise<void> {
    this.saved = [...rows];
    return Promise.resolve();
  }
}

const listed: SanctionsEntry = {
  id: 'e1',
  name: 'Navoi Muhandislik LLC',
  aliases: [],
  source: 'idb',
  sanctionedBy: 'World Bank',
  nationality: 'Uzbekistan',
  until: null,
};
const empty = { scalars: {}, collections: {} };
const orgs: ScreenedOrganization[] = [
  { organizationId: 'org_1', name: 'Navoiy Muhandislik', capability: empty },
  { organizationId: 'org_2', name: 'Fergana Roads', capability: empty },
];
const now = new Date('2026-10-06T02:30:00Z');

describe('ScreenOrganizationsHandler', () => {
  it('marks a close name for review and the rest clean, citing the list', async () => {
    const store = new MemoryScreening([listed], orgs);
    const handler = new ScreenOrganizationsHandler(store, new FixedClock(now));
    await expect(handler.handle({})).resolves.toEqual({ screened: 2, possibleMatches: 1 });
    expect(store.saved.map((row) => [row.organizationId, row.result])).toEqual([
      ['org_1', 'possible_match'],
      ['org_2', 'no_match'],
    ]);
    expect(store.saved[0]?.sources[0]).toContain('CC BY 4.0');
  });

  it('writes nothing before a list is stored: an empty list proves no one clean', async () => {
    const store = new MemoryScreening([], orgs);
    const handler = new ScreenOrganizationsHandler(store, new FixedClock(now));
    await expect(handler.handle({})).resolves.toMatchObject({ screened: 0 });
    expect(store.saved).toEqual([]);
  });

  it('writes nothing against a list the weekly refresh failed to renew', async () => {
    const stale = new MemoryScreening([listed], orgs, new Date('2026-09-01T00:00:00Z'));
    const handler = new ScreenOrganizationsHandler(stale, new FixedClock(now));
    await expect(handler.handle({})).resolves.toMatchObject({ screened: 0 });
    expect(stale.saved).toEqual([]);
  });
});
