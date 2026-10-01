import { inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { IT_DATABASE_URL, openItDatabase } from '../__fixtures__/it-database.js';
import type { DatabaseHandle } from '../client.js';
import { projects } from '../schema/projects.js';
import { notices } from '../schema/tenders.js';
import { inheritProjectSectors } from './project-sectors.js';

const NOW = new Date('2026-09-25T08:00:00.000Z');
const IDS = ['IT-SEC-WB', 'IT-SEC-ADB', 'IT-SEC-OTHER'];

describe.skipIf(IT_DATABASE_URL === undefined)('inheritProjectSectors', () => {
  let handle: DatabaseHandle;

  beforeAll(async () => {
    handle = openItDatabase();
    await handle.db.insert(projects).values([
      { id: 'P-IT-SEC', source: 'worldbank', sectorKeys: ['education', 'public_administration'] },
      { id: 'IT-SEC-001', source: 'adb', sectorKeys: ['energy'] },
    ]);
    const base = {
      lastSyncedAt: NOW,
      noticeType: 'Request for Expression of Interest',
      title: 'x',
    };
    await handle.db.insert(notices).values([
      { ...base, id: 'IT-SEC-WB', source: 'worldbank', projectId: 'P-IT-SEC' },
      {
        ...base,
        id: 'IT-SEC-ADB',
        source: 'adb',
        projectId: 'IT-SEC-001',
        sectorLabels: ['Finance'],
        sectors: ['finance'],
      },
      { ...base, id: 'IT-SEC-OTHER', source: 'worldbank', projectId: 'P-IT-SEC' },
    ]);
  });

  afterAll(async () => {
    await handle.close();
  });

  async function sectors(): Promise<Record<string, readonly string[]>> {
    const rows = await handle.db
      .select({ id: notices.id, sectors: notices.sectors })
      .from(notices)
      .where(inArray(notices.id, IDS));
    return Object.fromEntries(rows.map((row) => [row.id, row.sectors]));
  }

  it('gives only the named notices their project’s keys, and never overrides own labels', async () => {
    expect(await inheritProjectSectors(handle.db, { noticeIds: ['IT-SEC-WB', 'IT-SEC-ADB'] })).toBe(
      1,
    );
    expect(await sectors()).toEqual({
      'IT-SEC-WB': ['education', 'public_administration'],
      'IT-SEC-ADB': ['finance'],
      'IT-SEC-OTHER': [],
    });
  });

  it('follows a project refresh to all its notices, and is idempotent', async () => {
    expect(await inheritProjectSectors(handle.db, { projectIds: ['P-IT-SEC'] })).toBe(1);
    expect(await inheritProjectSectors(handle.db, 'all')).toBe(0);
    expect((await sectors())['IT-SEC-OTHER']).toEqual(['education', 'public_administration']);
  });
});
