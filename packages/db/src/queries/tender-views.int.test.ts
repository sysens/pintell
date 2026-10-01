import { and, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { IT_DATABASE_URL, openItDatabase } from '../__fixtures__/it-database.js';
import type { DatabaseHandle } from '../client.js';
import { notices } from '../schema/tenders.js';
import { type TenderFilterInput, tenderFilterWhere } from './tender-filters.js';
import { tenderOrderBy } from './tender-order.js';

// The Forecasting and Job Board lists as the API resolves them (`TENDER_VIEW_PRESETS` in
// @pintell/domain, which this package may not import), run by PostgreSQL with their orders.

const NOW = new Date('2026-09-25T08:00:00.000Z');
const EOI = 'Request for Expression of Interest';
const IDS = [
  'IT-V-GPN',
  'IT-V-PIPE',
  'IT-V-IC-SOON',
  'IT-V-IC-LATER',
  'IT-V-FIRM',
  'IT-V-IC-CLOSED',
];
const FORECASTING: TenderFilterInput = { kind: ['upcoming', 'potential'] };
const JOB_BOARD: TenderFilterInput = { kind: ['current'], audience: 'individual', stage: ['open'] };

describe.skipIf(IT_DATABASE_URL === undefined)('list views against PostgreSQL', () => {
  let handle: DatabaseHandle;

  beforeAll(async () => {
    handle = openItDatabase();
    const base = { lastSyncedAt: NOW, source: 'worldbank' as const, title: 'x' };
    const open = (id: string, deadline: string, audience: 'individual' | 'firm') => ({
      ...base,
      id,
      noticeType: EOI,
      category: 'consulting' as const,
      consultingAudience: audience,
      noticeDate: '2026-09-20',
      deadlineDate: deadline,
      deadlineAt: new Date(`${deadline}T12:00:00.000Z`),
    });
    await handle.db.insert(notices).values([
      {
        ...base,
        id: 'IT-V-GPN',
        noticeType: 'General Procurement Notice',
        opportunityKind: 'upcoming',
        noticeDate: '2026-09-10',
      },
      {
        ...base,
        id: 'IT-V-PIPE',
        noticeType: 'Pipeline Project',
        opportunityKind: 'potential',
        noticeDate: '2026-09-22',
      },
      open('IT-V-IC-SOON', '2026-10-01', 'individual'),
      open('IT-V-IC-LATER', '2026-11-15', 'individual'),
      open('IT-V-FIRM', '2026-10-05', 'firm'),
      open('IT-V-IC-CLOSED', '2026-09-01', 'individual'),
    ]);
  });

  afterAll(async () => {
    await handle.close();
  });

  async function list(filters: TenderFilterInput, sort: 'published' | 'deadline') {
    const rows = await handle.db
      .select({ id: notices.id })
      .from(notices)
      .where(and(inArray(notices.id, IDS), tenderFilterWhere(filters, NOW)))
      .orderBy(...tenderOrderBy(sort, undefined));
    return rows.map((row) => row.id);
  }

  it('forecasts upcoming and potential opportunities, newest first', async () => {
    expect(await list(FORECASTING, 'published')).toEqual(['IT-V-PIPE', 'IT-V-GPN']);
  });

  it('lists open calls for individuals on the job board, soonest deadline first', async () => {
    expect(await list(JOB_BOARD, 'deadline')).toEqual(['IT-V-IC-SOON', 'IT-V-IC-LATER']);
  });
});
