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
import { parseWorldBankSanctions } from './sanctions-worldbank.js';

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

describe('parseWorldBankSanctions', () => {
  // Rows as the debarred-firms page's API returned them on 4 December 2026 (fields trimmed).
  const row = (overrides: Readonly<Record<string, string | null>>) => ({
    SUPP_ID: 1,
    SUPP_NAME: 'FC LLC«KONTROLMATIK TECHNOLOGIES ORTA ASYA»',
    SUPP_TYPE_CODE: 'F',
    COUNTRY_NAME: 'Uzbekistan',
    ELIG_STAT: 'DEBARRED',
    DEBAR_FROM_DATE: '2025-12-10',
    DEBAR_TO_DATE: '2026-12-09',
    DEBAR_REASON: 'Fraudulent Practice',
    ADD_SUPP_INFO: null,
    ...overrides,
  });

  it('reads own debarments, cross-debarments, open-ended ones and also-known-as names', () => {
    const body = JSON.stringify({
      response: {
        ZPROCSUPP: [
          row({}),
          row({
            SUPP_NAME: 'KUVASOY TAMIR KURLISH LLC',
            DEBAR_TO_DATE: '2999-12-31',
            ADD_SUPP_INFO: '(f/k/a QUVASOY MUKAMMAL TAMIR LLC) (Reg. No. 300494794)   *371',
          }),
          row({
            SUPP_NAME: 'MR. LI',
            SUPP_TYPE_CODE: 'I',
            ELIG_STAT: 'X-DEBARRED',
            DEBAR_REASON: 'Cross Debrament: ADB',
            ADD_SUPP_INFO: '*192 (AKA MR. LI YI)',
          }),
          row({
            SUPP_NAME: 'X SARL',
            ELIG_STAT: 'X-DEBARRED',
            DEBAR_REASON: 'Cross Debarment: AFDB',
          }),
          row({ SUPP_NAME: '  ' }),
        ],
      },
    });
    const [first, ...rest] = parseWorldBankSanctions(body);
    expect(first).toMatchObject({
      name: 'FC LLC«KONTROLMATIK TECHNOLOGIES ORTA ASYA»',
      aliases: [],
      entityKind: 'Firm',
      nationality: null,
      country: 'Uzbekistan',
      sanctionedBy: 'World Bank',
      practice: 'Fraudulent Practice',
      fromDate: '2025-12-10',
      untilDate: '2026-12-09',
    });
    expect(rest).toHaveLength(3);
    expect(rest[0]).toMatchObject({ aliases: ['QUVASOY MUKAMMAL TAMIR LLC'], untilDate: null });
    expect(rest[1]).toMatchObject({
      entityKind: 'Individual',
      aliases: ['MR. LI YI'],
      sanctionedBy: 'ADB cross debarment',
      practice: null,
    });
    expect(rest[2]).toMatchObject({ sanctionedBy: 'AfDB cross debarment' });
  });

  it('refuses a body without the list', () => {
    expect(() => parseWorldBankSanctions('{"response":{}}')).toThrow();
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
