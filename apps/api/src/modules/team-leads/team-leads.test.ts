import { Test } from '@nestjs/testing';
import {
  OPPORTUNITY_NOTICE_TYPES,
  teamLeadDetailSchema,
  teamLeadListResponseSchema,
} from '@pintell/contracts';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { NoticeCatalogRepository } from '../catalog/notice-catalog.repository.js';
import { listRow, passthroughCache } from '../catalog/testing/fixtures.js';
import {
  openFirstOrder,
  type RosterRecord,
  type TeamLeadRecord,
  TeamLeadsRepository,
} from './team-leads.repository.js';
import { TeamLeadsService } from './team-leads.service.js';

const lead: TeamLeadRecord = {
  key: 'mohini kak',
  name: 'Mohini Kak',
  title: 'Senior Water Specialist',
  unit: 'Water Global Practice',
  dutyStation: 'Tashkent',
  email: 'mkak@worldbank.org',
  emailSource: 'pattern',
  emailConfidence: 0.5,
  summary: null,
  bio: null,
  profileUrl: 'https://www.worldbank.org/en/about/people/m/mohini-kak',
  bankPageUrl: null,
  photoUrl: 'javascript:alert(1)',
  links: [
    { kind: 'publication', url: 'https://openknowledge.worldbank.org/x' },
    { kind: 'profile', url: 'ftp://example.org/cv' },
  ],
  bankPageCheckedAt: null,
  enrichedAt: new Date('2026-09-01T00:00:00.000Z'),
};

const rosterRow: RosterRecord = {
  key: 'mohini kak',
  name: 'Mohini Kak',
  title: 'Senior Water Specialist',
  unit: null,
  dutyStation: 'Tashkent',
  email: 'mkak@worldbank.org',
  emailSource: 'pattern',
  checkedAt: new Date('2026-09-01T00:00:00.000Z'),
  projects: 3,
  openNotices: 1,
};

async function service(projects: readonly string[], roster: readonly RosterRecord[] = []) {
  const asked: string[] = [];
  const searches: (string | undefined)[] = [];
  const moduleRef = await Test.createTestingModule({
    providers: [
      TeamLeadsService,
      {
        provide: TeamLeadsRepository,
        useValue: {
          find: (key: string) => {
            asked.push(key);
            return Promise.resolve(key === 'mohini kak' ? lead : null);
          },
          projectsLedBy: () =>
            Promise.resolve(
              projects.map((id) => ({
                id,
                name: null,
                country: 'Uzbekistan',
                status: 'Active',
                implementingAgency: null,
                totalAmountUsd: '5000000',
                projectUrl: null,
              })),
            ),
          noticeCounts: () => Promise.resolve({ notices: 4, open: 1 }),
          roster: (q: string | undefined) => {
            searches.push(q);
            return Promise.resolve(roster);
          },
          rosterCount: () => Promise.resolve(roster.length + 30),
        },
      },
      {
        provide: NoticeCatalogRepository,
        useValue: { listRows: () => Promise.resolve([listRow()]) },
      },
      { provide: CacheService, useValue: passthroughCache },
    ],
  }).compile();
  return { leads: moduleRef.get(TeamLeadsService), asked, searches };
}

describe('TeamLeadsService', () => {
  it('reads the stored key from the URL slug and keeps the address’s provenance', async () => {
    const { leads, asked } = await service(['P123456']);
    const detail = await leads.detail('mohini-kak');
    expect(teamLeadDetailSchema.parse(detail)).toEqual(detail);
    expect(asked).toEqual(['mohini kak']);
    expect(detail).toMatchObject({
      slug: 'mohini-kak',
      workEmail: 'mkak@worldbank.org',
      emailSource: 'pattern',
      emailConfidence: 0.5,
      photoUrl: null,
      organization: 'World Bank',
      stats: { projects: 1, notices: 4, openNotices: 1 },
    });
    expect(detail.links).toEqual([
      { url: 'https://openknowledge.worldbank.org/x', kind: 'publication' },
    ]);
    expect(detail.notices).toHaveLength(1);
  });

  it('serves a lead with no mirrored project without querying notices', async () => {
    const { leads } = await service([]);
    expect((await leads.detail('mohini-kak')).stats).toEqual({
      projects: 0,
      notices: 0,
      openNotices: 0,
    });
  });

  it('answers 404 for an unknown lead', async () => {
    const { leads } = await service([]);
    await expect(leads.detail('nobody-here')).rejects.toMatchObject({ status: 404 });
  });

  it('lists open opportunities first with the literal partial-index predicate', () => {
    const [first] = openFirstOrder(new Date('2026-09-24T00:00:00.000Z'));
    const rendered = first === undefined ? '' : new PgDialect().sqlToQuery(first).sql;
    const types = OPPORTUNITY_NOTICE_TYPES.map((type) => `'${type}'`).join(', ');
    expect(rendered).toContain(`in (${types})`);
  });
});

describe('TeamLeadsService.list', () => {
  it('pages the roster with URL slugs and counts, dropping a key that cannot be linked', async () => {
    const { leads, searches } = await service([], [rosterRow, { ...rosterRow, key: '!!!' }]);
    const page = await leads.list({ q: 'kak', page: 2, pageSize: 20 });
    expect(teamLeadListResponseSchema.parse(page)).toEqual(page);
    expect(searches).toEqual(['kak']);
    expect(page).toMatchObject({ page: 2, total: 32, totalIsEstimate: false });
    expect(page.items).toEqual([
      {
        slug: 'mohini-kak',
        name: 'Mohini Kak',
        title: 'Senior Water Specialist',
        unit: null,
        countryOffice: 'Tashkent',
        workEmail: 'mkak@worldbank.org',
        emailSource: 'pattern',
        checkedAt: '2026-09-01T00:00:00.000Z',
        projects: 3,
        openNotices: 1,
      },
    ]);
  });
});
