import { text } from 'node:stream/consumers';

import { describe, expect, it } from 'vitest';

import {
  actor,
  AuditRecorder,
  CacheRecorder,
  FakeTransactions,
  NOW,
} from '../testing/console-fakes.js';
import type { AwardReviewRow, StoredCategory } from './categories.repository.js';
import { CategoriesService, type CategoryStore } from './categories.service.js';

const stored: StoredCategory[] = [
  { id: 'OP001', category: 'supply', subcategory: null, categorySource: 'rules' },
  { id: 'OP002', category: 'consulting', subcategory: 'audit', categorySource: 'rules' },
  { id: 'OP003', category: 'construction', subcategory: null, categorySource: 'manual' },
];

const award: AwardReviewRow = {
  noticeId: 'OP900',
  source: 'worldbank',
  category: 'consulting',
  subcategory: 'engineering',
  title: '=HYPERLINK("http://evil")',
  projectName: 'Water supply',
  country: 'Uzbekistan',
  procurementGroup: 'CS',
  procurementMethodCode: 'QCBS',
  supplierName: 'Acme LLC',
  supplierCountry: 'Uzbekistan',
  contractPrice: '125000.00',
  currency: 'USD',
  awardDate: '2026-05-01',
  categorySource: 'rules',
  adbProjectUrl: null,
};

function setup(awards: AwardReviewRow[] = []) {
  const transactions = new FakeTransactions();
  const applied: { id: string; category: string; subcategory: string | null }[] = [];
  const store: CategoryStore = {
    transaction: transactions.run,
    exportRows: () => Promise.resolve({ rows: [], total: 0 }),
    awardBatch: (_query, offset, limit) => Promise.resolve(awards.slice(offset, offset + limit)),
    storedCategories: (ids) => Promise.resolve(stored.filter((row) => ids.includes(row.id))),
    applyCorrection: (id, correction) => {
      applied.push({ id, ...correction });
      return Promise.resolve();
    },
  };
  const audit = new AuditRecorder();
  const cache = new CacheRecorder();
  const service = new CategoriesService(store, audit, cache);
  return { service, applied, audit, cache };
}

describe('CategoriesService import', () => {
  it('applies nothing when any row is unknown or repeated, and reports every problem', async () => {
    const { service, applied, audit, cache } = setup();
    const result = await service.import(
      {
        rows: [
          { noticeId: 'OP001', category: 'it', subcategory: null },
          { noticeId: 'OP404', category: 'it', subcategory: null },
          { noticeId: 'OP001', category: 'supply', subcategory: null },
        ],
      },
      actor,
      NOW,
    );
    expect(result).toEqual({
      received: 3,
      updated: 0,
      unchanged: 0,
      notFound: 1,
      duplicates: 1,
      errors: [
        { row: 1, noticeId: 'OP404', code: 'not_found' },
        { row: 2, noticeId: 'OP001', code: 'duplicate' },
      ],
    });
    expect(applied).toEqual([]);
    expect(audit.entries).toEqual([]);
    expect(cache.invalidated).toEqual([]);
  });

  it('writes changes as manual, leaves unchanged and protected rows alone, then invalidates', async () => {
    const { service, applied, audit, cache } = setup();
    const result = await service.import(
      {
        rows: [
          { noticeId: 'OP001', category: 'consulting', subcategory: 'training' },
          { noticeId: 'OP002', category: 'consulting', subcategory: 'audit' },
          { noticeId: 'OP003', category: 'supply', subcategory: null },
        ],
      },
      actor,
      NOW,
    );
    expect(result).toEqual({
      received: 3,
      updated: 1,
      unchanged: 2,
      notFound: 0,
      duplicates: 0,
      errors: [],
    });
    expect(applied).toEqual([
      { id: 'OP001', action: 'change', category: 'consulting', subcategory: 'training' },
    ]);
    expect(audit.entries[0]).toMatchObject({
      action: 'category.import',
      metadata: { received: 3, updated: 1, unchanged: 2 },
    });
    expect(cache.invalidated).toEqual([['tenders']]);
  });
});

describe('CategoriesService CSV export', () => {
  it('streams the award spreadsheet with a BOM and neutralised formula cells', async () => {
    const { service } = setup([award]);
    const file = service.exportCsv({ limit: 1000 });
    const csv = await text(file.getStream());
    const [header, row] = csv.split('\r\n');
    expect(header?.startsWith('\u{feff}notice_id,category,subcategory,title')).toBe(true);
    expect(row).toContain('OP900,consulting,engineering,');
    expect(row).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(row).toContain(
      'yes,https://projects.worldbank.org/en/projects-operations/procurement-detail/OP900',
    );
    expect(file.getHeaders().type).toBe('text/csv; charset=utf-8');
  });

  it('stops at the requested limit across batches', async () => {
    const many = Array.from({ length: 1200 }, (_, index) => ({
      ...award,
      noticeId: `OP${String(index).padStart(5, '0')}`,
    }));
    const { service } = setup(many);
    const csv = await text(service.exportCsv({ limit: 700 }).getStream());
    // Header + 700 rows, each ended by CRLF.
    expect(csv.split('\r\n').filter((line) => line !== '')).toHaveLength(701);
  });
});
