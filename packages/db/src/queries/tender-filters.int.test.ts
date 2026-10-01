import { and, asc, inArray, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { IT_DATABASE_URL, openItDatabase } from '../__fixtures__/it-database.js';
import type { DatabaseHandle } from '../client.js';
import { organizations } from '../schema/accounts.js';
import { documents, noticeDocuments } from '../schema/documents.js';
import { projects } from '../schema/projects.js';
import { notices } from '../schema/tenders.js';
import { type TenderFilterInput, tenderFilterWhere, withoutFilters } from './tender-filters.js';
import { tenderOrderBy } from './tender-order.js';
import { stageExpression } from './tender-stage.js';

// Every filter of the shared builder executed by PostgreSQL, not only rendered: a
// parameter postgres-js cannot serialise (a bare Date), an operator on the wrong type or
// an ambiguous column only fails here.

const NOW = new Date('2026-09-24T08:00:00.000Z');
const OPEN = 'IT-OPEN';
const CLOSED = 'IT-CLOSED';
const AWARD = 'IT-AWARD';
const INFO = 'IT-INFO';
const UNDATED = 'IT-UNDATED';
const ABROAD = 'IT-ABROAD';
const ALL = [ABROAD, AWARD, CLOSED, INFO, OPEN, UNDATED];
const EOI = 'Request for Expression of Interest';
const IFB = 'Invitation for Bids';
const HEX = (digit: string) => digit.repeat(64);

async function seed(handle: DatabaseHandle): Promise<void> {
  const { db } = handle;
  await db.insert(organizations).values({ id: 'org_it_filters', name: 'Filters' });
  await db.insert(projects).values({
    id: 'P-IT-1',
    status: 'Active',
    implementingAgency: 'Ministry of Transport',
    teamLeadRaw: 'Jane Doe, John Roe',
    totalAmountUsd: '50000000',
  });
  const base = { lastSyncedAt: NOW };
  await db.insert(notices).values([
    {
      ...base,
      id: OPEN,
      source: 'worldbank',
      noticeType: EOI,
      noticeStatus: 'Published',
      title: 'Consultant for road rehabilitation design',
      country: 'Uzbekistan',
      countries: ['Uzbekistan'],
      projectId: 'P-IT-1',
      category: 'consulting',
      subcategory: 'engineering',
      consultingAudience: 'firm',
      procurementMethodCode: 'QCBS',
      noticeDate: '2026-09-01',
      deadlineDate: '2026-10-01',
      deadlineAt: new Date('2026-10-01T10:00:00Z'),
    },
    {
      ...base,
      id: CLOSED,
      source: 'adb',
      noticeType: IFB,
      title: 'Supply of laboratory equipment',
      country: 'Kyrgyz Republic',
      countries: ['Kyrgyz Republic', 'Tajikistan'],
      projectId: 'P-IT-2',
      category: 'supply',
      sectors: ['health', 'social_protection'],
      sectorLabels: ['Health and social protection'],
      noticeDate: '2026-08-01',
      deadlineDate: '2026-09-01',
      deadlineAt: new Date('2026-09-01T06:00:00Z'),
    },
    {
      ...base,
      id: AWARD,
      source: 'worldbank',
      noticeType: 'Contract Award',
      title: 'Award: bridge works',
      country: 'Uzbekistan',
      countries: ['Uzbekistan'],
      category: 'construction',
      noticeDate: '2026-09-20',
    },
    {
      ...base,
      id: INFO,
      source: 'ebrd',
      title: 'General procurement notice',
      opportunityKind: 'upcoming',
    },
    {
      ...base,
      id: UNDATED,
      source: 'worldbank',
      noticeType: IFB,
      title: 'Office cleaning services',
      country: 'Kenya',
      countries: ['Kenya'],
      category: 'services',
      noticeDate: '2026-09-10',
    },
    {
      ...base,
      id: ABROAD,
      source: 'worldbank',
      noticeType: IFB,
      title: 'Hospital information system',
      country: 'Kenya',
      countries: ['Kenya'],
      category: 'it',
      noticeDate: '2026-09-15',
      deadlineDate: '2026-10-15',
      deadlineAt: new Date('2026-10-15T09:00:00Z'),
    },
  ]);
  const [mirrored, pending, uploaded] = await db
    .insert(documents)
    .values([
      {
        origin: 'mirrored',
        url: 'https://example.org/tor.pdf',
        urlHash: HEX('a'),
        status: 'fetched',
      },
      { origin: 'mirrored', url: 'https://example.org/bid.pdf', urlHash: HEX('b') },
      { origin: 'uploaded', ownerOrganizationId: 'org_it_filters', status: 'fetched' },
    ])
    .returning({ id: documents.id });
  if (mirrored === undefined || pending === undefined || uploaded === undefined) {
    throw new Error('fixture documents were not inserted');
  }
  await db.insert(noticeDocuments).values([
    { noticeId: OPEN, documentId: mirrored.id },
    { noticeId: CLOSED, documentId: pending.id },
    { noticeId: ABROAD, documentId: uploaded.id },
  ]);
}

describe.skipIf(IT_DATABASE_URL === undefined)('tender filters against PostgreSQL', () => {
  let handle: DatabaseHandle;

  beforeAll(async () => {
    handle = openItDatabase();
    await seed(handle);
  });

  afterAll(async () => {
    await handle.close();
  });

  async function matching(filters: TenderFilterInput): Promise<string[]> {
    const rows = await handle.db
      .select({ id: notices.id })
      .from(notices)
      .where(and(inArray(notices.id, ALL), tenderFilterWhere(filters, NOW)))
      .orderBy(asc(notices.id));
    return rows.map((row) => row.id);
  }

  const cases: [string, TenderFilterInput, string[]][] = [
    ['no filter', {}, ALL],
    ['full-text query', { q: 'rehabilitation consultant' }, [OPEN]],
    ['typed country, any case', { country: ['uzbekistan'] }, [AWARD, OPEN]],
    [
      'canonical spelling in the countries array',
      { country: ['kyrgyzstan'], canonicalCountries: ['Kyrgyz Republic'] },
      [CLOSED],
    ],
    ['unknown country group', { countryGroupMembers: null }, []],
    ['country group', { countryGroupMembers: ['Tajikistan', 'Uzbekistan'] }, [AWARD, CLOSED, OPEN]],
    ['source', { source: ['adb', 'ebrd'] }, [CLOSED, INFO]],
    ['category', { category: ['consulting', 'it'] }, [ABROAD, OPEN]],
    ['subcategory', { subcategory: ['engineering'] }, [OPEN]],
    ['audience', { audience: 'firm' }, [OPEN]],
    ['sector, any of the listed', { sector: ['energy', 'social_protection'] }, [CLOSED]],
    ['opportunity kind', { kind: ['upcoming', 'potential'] }, [INFO]],
    ['notice type', { noticeType: ['Contract Award'] }, [AWARD]],
    ['procurement method', { procurementMethod: ['QCBS'] }, [OPEN]],
    ['stage open', { stage: ['open'] }, [ABROAD, OPEN]],
    ['stage closed', { stage: ['closed'] }, [CLOSED]],
    ['stage awarded', { stage: ['awarded'] }, [AWARD]],
    ['stage information', { stage: ['information'] }, [INFO, UNDATED]],
    ['several stages', { stage: ['open', 'awarded'] }, [ABROAD, AWARD, OPEN]],
    ['deadline from', { deadlineFrom: '2026-10-01' }, [ABROAD, OPEN]],
    ['deadline to', { deadlineTo: '2026-10-01' }, [CLOSED, OPEN]],
    [
      'published range',
      { publishedFrom: '2026-09-10', publishedTo: '2026-09-16' },
      [ABROAD, UNDATED],
    ],
    ['project id', { projectId: 'P-IT-1' }, [OPEN]],
    ['has a public document', { hasDocuments: true }, [OPEN]],
    ['has no public document', { hasDocuments: false }, [ABROAD, AWARD, CLOSED, INFO, UNDATED]],
    ['focus in a region', { focus: true, focusCountries: ['Uzbekistan'] }, [OPEN]],
    ['focus anywhere', { focus: true }, [ABROAD, OPEN]],
    [
      'focus complement, NULLs included',
      { focus: false, focusCountries: ['Uzbekistan'] },
      [ABROAD, AWARD, CLOSED, INFO, UNDATED],
    ],
    ['notice ids', { noticeId: [INFO, OPEN] }, [INFO, OPEN]],
    ['country contains', { countryContains: 'KYRGYZ' }, [CLOSED]],
    ['notice status', { noticeStatus: 'published' }, [OPEN]],
    ['has a deadline', { hasDeadline: true }, [ABROAD, CLOSED, OPEN]],
    ['has no deadline', { hasDeadline: false }, [AWARD, INFO, UNDATED]],
    ['project mirrored', { hasProject: true }, [OPEN]],
    ['project not mirrored', { hasProject: false }, [ABROAD, AWARD, CLOSED, INFO, UNDATED]],
    ['project team lead', { projectTeamLead: 'roe' }, [OPEN]],
    ['project status', { projectStatus: 'active' }, [OPEN]],
    ['project agency', { projectAgency: 'transport' }, [OPEN]],
    ['project amount', { projectAmountMin: 10_000_000, projectAmountMax: 60_000_000 }, [OPEN]],
    ['project amount ceiling', { projectAmountMax: 1000 }, []],
    [
      'everything at once',
      { q: 'consultant', country: ['uzbekistan'], stage: ['open'], category: ['consulting'] },
      [OPEN],
    ],
  ];

  it.each(cases)('%s', async (_name, filters, expected) => {
    expect(await matching(filters)).toEqual(expected);
  });

  it('counts a facet without its own filter', async () => {
    const filters: TenderFilterInput = { category: ['supply'], stage: ['open'] };
    expect(await matching(filters)).toEqual([]);
    expect(await matching(withoutFilters(filters, ['category']))).toEqual([ABROAD, OPEN]);
  });

  it('groups by the stage expression, by position as the facet query does', async () => {
    // Grouping by the expression itself would bind `now` again as new parameters, which
    // PostgreSQL does not recognise as the selected expression.
    const rows = await handle.db
      .select({ stage: stageExpression(NOW), count: sql<number>`count(*)::int` })
      .from(notices)
      .where(inArray(notices.id, ALL))
      .groupBy(sql`1`);
    expect(Object.fromEntries(rows.map((row) => [row.stage, row.count]))).toEqual({
      open: 2,
      closed: 1,
      awarded: 1,
      information: 2,
    });
  });

  it('orders by every sort the list offers', async () => {
    async function ordered(sort: Parameters<typeof tenderOrderBy>[0], q?: string) {
      const rows = await handle.db
        .select({ id: notices.id })
        .from(notices)
        .leftJoin(projects, sql`${projects.id} = ${notices.projectId}`)
        .where(
          and(
            inArray(notices.id, ALL),
            q === undefined ? undefined : tenderFilterWhere({ q }, NOW),
          ),
        )
        .orderBy(...tenderOrderBy(sort, q));
      return rows.map((row) => row.id);
    }
    expect(await ordered(undefined)).toEqual([AWARD, ABROAD, UNDATED, OPEN, CLOSED, INFO]);
    expect(await ordered('deadline')).toEqual([CLOSED, OPEN, ABROAD, UNDATED, INFO, AWARD]);
    expect((await ordered('value'))[0]).toBe(OPEN);
    expect(new Set(await ordered('relevance', 'road or bridge'))).toEqual(new Set([AWARD, OPEN]));
  });
});
