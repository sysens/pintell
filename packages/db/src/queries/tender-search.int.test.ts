import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { IT_DATABASE_URL, openItDatabase, rolledBack } from '../__fixtures__/it-database.js';
import type { DatabaseHandle } from '../client.js';
import { notices } from '../schema/tenders.js';
import { type TenderFilterInput, tenderFilterWhere } from './tender-filters.js';
import { tenderOrderBy } from './tender-order.js';
import { stageExpression } from './tender-stage.js';

// What the November 2026 audit found, executed by PostgreSQL: accents in a
// search, a search for an id, a prequalification invitation's stage, and the
// country spellings migration 0031 rewrites.

const NOW = new Date('2026-11-27T12:00:00.000Z');
const FRENCH = 'ITS-FR';
const TURKISH = 'ITS-TR';
const PREQUALIFICATION = 'OP00999001';
const EBRD = 'EBRD-99900100';
const CSRN = 'ADB-CSRN-999002';
const ALL = [FRENCH, TURKISH, PREQUALIFICATION, EBRD, CSRN];
const IFB = 'Invitation for Bids';
const AHEAD = new Date('2026-12-20T10:00:00Z');
const MIGRATION = join(
  import.meta.dirname,
  '..',
  '..',
  'migrations',
  '0031_tender_audit_fixes.sql',
);

async function seed(handle: DatabaseHandle): Promise<void> {
  const base = { lastSyncedAt: NOW, deadlineAt: AHEAD, noticeDate: '2026-11-20' };
  await handle.db.insert(notices).values([
    {
      ...base,
      id: FRENCH,
      source: 'worldbank',
      noticeType: IFB,
      title: 'Travaux d’électrification rurale',
      country: "Cote d'Ivoire",
      countries: ["Cote d'Ivoire"],
    },
    {
      ...base,
      id: TURKISH,
      source: 'aiib',
      noticeType: IFB,
      title: 'Eastern Türkiye Middle Corridor Railway',
      country: 'Turkiye',
      countries: ['Turkiye'],
    },
    {
      ...base,
      id: PREQUALIFICATION,
      source: 'worldbank',
      noticeType: 'Invitation for Prequalification',
      title: 'Construction of a 220kV double-circuit transmission line',
      country: 'Mongolia',
      countries: ['Mongolia'],
      projectId: 'P999001',
    },
    {
      ...base,
      id: EBRD,
      source: 'ebrd',
      noticeType: IFB,
      title: 'Rehabilitation of the M1 road',
      country: 'Turkey',
      countries: ['Turkey', 'Bénin', 'Turkiye'],
    },
    {
      ...base,
      id: CSRN,
      source: 'adb',
      noticeType: 'Request for Expression of Interest',
      title: 'Rolling stock procurement adviser',
      country: 'Georgia',
      countries: ['Georgia'],
      projectId: '69999-001',
    },
  ]);
}

describe.skipIf(IT_DATABASE_URL === undefined)('tender search against PostgreSQL', () => {
  let handle: DatabaseHandle;

  beforeAll(async () => {
    handle = openItDatabase();
    await seed(handle);
  });

  afterAll(async () => {
    await handle.db.delete(notices).where(inArray(notices.id, ALL));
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

  it('finds accented text with or without the accents', async () => {
    expect(await matching({ q: 'électrification' })).toEqual([FRENCH]);
    expect(await matching({ q: 'electrification' })).toEqual([FRENCH]);
    expect(await matching({ q: 'ELECTRIFICATION rurale' })).toEqual([FRENCH]);
    expect(await matching({ q: 'Türkiye' })).toEqual([TURKISH]);
    expect(await matching({ q: 'Turkiye' })).toEqual([TURKISH]);
  });

  it('finds a notice by its id, a bank number or its project id', async () => {
    expect(await matching({ q: 'OP00999001' })).toEqual([PREQUALIFICATION]);
    expect(await matching({ q: 'op00999001' })).toEqual([PREQUALIFICATION]);
    expect(await matching({ q: 'P999001' })).toEqual([PREQUALIFICATION]);
    expect(await matching({ q: '99900100' })).toEqual([EBRD]);
    expect(await matching({ q: '999002' })).toEqual([CSRN]);
    expect(await matching({ q: 'E-069999-001' })).toEqual([CSRN]);
    expect(await matching({ q: 'OP00999999' })).toEqual([]);
  });

  it('lists the notice an id names first under relevance', async () => {
    const rows = await handle.db
      .select({ id: notices.id })
      .from(notices)
      .where(and(inArray(notices.id, ALL), tenderFilterWhere({ q: 'OP00999001' }, NOW)))
      .orderBy(...tenderOrderBy(undefined, 'OP00999001'));
    expect(rows.map((row) => row.id)).toEqual([PREQUALIFICATION]);
  });

  it('lists a prequalification invitation as open until its deadline', async () => {
    expect(await matching({ stage: ['open'] })).toContain(PREQUALIFICATION);
    expect(await matching({ stage: ['information'] })).not.toContain(PREQUALIFICATION);
    const after = new Date('2027-01-01T00:00:00Z');
    const [row] = await handle.db
      .select({ now: stageExpression(NOW), later: stageExpression(after) })
      .from(notices)
      .where(eq(notices.id, PREQUALIFICATION));
    expect(row).toEqual({ now: 'open', later: 'closed' });
  });

  it('gives stored countries one spelling, as migration 0031 does', async () => {
    const updates = readFileSync(MIGRATION, 'utf8')
      .split('--> statement-breakpoint')
      .filter((statement) => statement.includes('UPDATE "notices"'));
    expect(updates).toHaveLength(2);
    expect(await matching({ country: ['Turkiye'] })).toEqual([EBRD, TURKISH]);
    await rolledBack(handle.db, async (tx) => {
      for (const update of updates) {
        await tx.execute(sql.raw(update));
      }
      const [row] = await tx
        .select({ country: notices.country, countries: notices.countries })
        .from(notices)
        .where(eq(notices.id, EBRD));
      // Rewritten, merged with the spelling already listed, order kept.
      expect(row).toEqual({ country: 'Turkiye', countries: ['Turkiye', 'Benin'] });
      const untouched = await tx
        .select({ countries: notices.countries })
        .from(notices)
        .where(eq(notices.id, CSRN));
      expect(untouched).toEqual([{ countries: ['Georgia'] }]);
    });
  });
});
