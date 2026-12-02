import { NotFoundException } from '@nestjs/common';
import { companyRadarSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { STUB_DATABASE } from '../member/testing/stubs.js';
import {
  type CompanyAwardFlags,
  CompanyRadarRepository,
  type SanctionListRow,
} from './company-radar.repository.js';
import { CompanyRadarService } from './company-radar.service.js';

const royal = (id: string, fetchedAt: string): SanctionListRow => ({
  id,
  name: 'Royal Dizayn Loyiha (TIN No. 300898378)',
  nameKey: 'royal dizayn loyiha tin no 300898378',
  aliases: ['NULL'],
  source: 'idb',
  sanctionedBy: 'WBG cross debarment',
  country: 'Uzbekistan',
  nationality: 'Uzbekistan',
  practice: 'Coercion',
  from: '2019-07-22',
  until: null,
  fetchedAt: new Date(fetchedAt),
});

class FakeRadar extends CompanyRadarRepository {
  constructor(
    private readonly company: { name: string; country: string | null } | null,
    private readonly rows: SanctionListRow[],
    private readonly flags: CompanyAwardFlags[],
  ) {
    super(STUB_DATABASE);
  }

  override appearance(): Promise<{ name: string; country: string | null } | null> {
    return Promise.resolve(this.company);
  }

  override sanctionList(): ReturnType<CompanyRadarRepository['sanctionList']> {
    return Promise.resolve({
      rows: this.rows,
      mirror: { cursorMode: 'write', caughtUpAt: new Date('2026-12-01T16:57:00Z') },
    });
  }

  override awardFlags(): Promise<CompanyAwardFlags[]> {
    return Promise.resolve(this.flags);
  }
}

const NOW = new Date('2026-12-01T18:00:00Z');

describe('CompanyRadarService', () => {
  it('names the listing once, though the list holds two copies of it, dated by the mirror', async () => {
    const copies = [royal('own', '2026-11-15T02:28:01Z'), royal('fed', '2026-11-24T19:06:50Z')];
    const service = new CompanyRadarService(
      new FakeRadar({ name: 'ROYAL DIZAYN LOYIHA', country: 'Uzbekistan' }, copies, []),
    );
    const radar = await service.forCompany('royal-dizayn-loyiha', NOW);
    expect(companyRadarSchema.parse(radar)).toEqual(radar);
    expect(radar.sanctions).toEqual([
      {
        listed: 'Royal Dizayn Loyiha (TIN No. 300898378)',
        sanctionedBy: 'WBG cross debarment',
        country: 'Uzbekistan',
        practice: 'Coercion',
        from: '2019-07-22',
        until: null,
        activeToday: true,
        barsBankTenders: true,
        match: 'exact',
        sameCountry: true,
      },
    ]);
    expect(radar.sanctionsCheckedAt).toBe('2026-12-01T16:57:00.000Z');
  });

  it('lists the awards the award checks flagged, worst first, and counts every award read', async () => {
    const flags: CompanyAwardFlags[] = [
      {
        noticeId: 'OP1',
        title: 'Clean award',
        role: 'awarded',
        awardDate: '2026-05-01',
        signals: [],
      },
      {
        noticeId: 'OP2',
        title: 'Water meters',
        role: 'evaluated',
        awardDate: '2024-03-12',
        signals: [
          { code: 'single_bid', severity: 'low' },
          { code: 'lowest_bid_not_awarded', severity: 'medium' },
        ],
      },
      {
        noticeId: 'OP3',
        title: 'Vehicles',
        role: 'awarded',
        awardDate: '2023-10-30',
        signals: [{ code: 'price_above_evaluated', severity: 'high' }],
      },
    ];
    const service = new CompanyRadarService(
      new FakeRadar({ name: 'GENERAL SOLUTION', country: 'Uzbekistan' }, [], flags),
    );
    const radar = await service.forCompany('general-solution', NOW);
    expect(radar.awardsChecked).toBe(3);
    expect(radar.awards.map((award) => [award.noticeId, award.severity, award.codes])).toEqual([
      ['OP3', 'high', ['price_above_evaluated']],
      ['OP2', 'medium', ['lowest_bid_not_awarded', 'single_bid']],
    ]);
    expect(radar.sanctions).toEqual([]);
    expect(radar.sanctionsCheckedAt).toBeNull();
  });

  it('takes a firm registered where the list says as the same country, though listed at another address', async () => {
    const listing: SanctionListRow = {
      ...royal('caucasia', '2026-11-24T19:06:50Z'),
      name: 'CNN Caucasia LLC',
      nameKey: 'cnn caucasia llc',
      aliases: [],
      country: 'Azerbaijan',
      nationality: 'Georgia',
      practice: 'Fraud',
      from: '2025-01-02',
      until: '2026-12-09',
    };
    const service = new CompanyRadarService(
      new FakeRadar({ name: 'CNN Caucasia', country: 'Georgia' }, [listing], []),
    );
    const radar = await service.forCompany('cnn-caucasia', NOW);
    expect(radar.sanctions.map((sanction) => [sanction.country, sanction.sameCountry])).toEqual([
      ['Azerbaijan', true],
    ]);
  });

  it('answers 404 for a name on no award', async () => {
    const service = new CompanyRadarService(new FakeRadar(null, [], []));
    await expect(service.forCompany('nobody', NOW)).rejects.toBeInstanceOf(NotFoundException);
  });
});
