import { describe, expect, it } from 'vitest';

import {
  actor,
  AuditRecorder,
  CacheRecorder,
  FakeTransactions,
  NOW,
} from '../testing/console-fakes.js';
import { documentStage, statusesForStages } from './document-rows.js';
import { type NoticeRow, toConsoleNotice } from './notice-rows.js';
import { type NoticeStore, NoticesService, resanitizePlan } from './notices.service.js';

const RAW = '<p onclick="steal()">Scope of <b>works</b></p><script>alert(1)</script>';

function setup(bodies: { bodyHtml: string | null; bodyRaw: string | null } | null) {
  const saved: (string | null)[] = [];
  const transactions = new FakeTransactions();
  const store: NoticeStore = {
    transaction: transactions.run,
    list: () => Promise.resolve({ rows: [], total: { total: 0, isEstimate: false } }),
    detail: () => Promise.resolve(null),
    options: () => Promise.resolve({ noticeTypes: [], procurementMethods: [] }),
    bodiesForUpdate: () => Promise.resolve(bodies),
    saveSanitized: (_id, html) => {
      saved.push(html);
      return Promise.resolve();
    },
  };
  const audit = new AuditRecorder();
  const cache = new CacheRecorder();
  return { service: new NoticesService(store, audit, cache), saved, audit, cache, transactions };
}

describe('NoticesService.resanitize', () => {
  it('re-runs the sanitiser over the raw body, stores it, audits and bumps the tenders tag', async () => {
    const { service, saved, audit, cache } = setup({ bodyHtml: RAW, bodyRaw: RAW });
    const result = await service.resanitize('OP00312345', actor);
    expect(saved).toHaveLength(1);
    expect(saved[0]).not.toContain('script');
    expect(saved[0]).not.toContain('onclick');
    expect(result).toEqual({
      noticeId: 'OP00312345',
      changed: true,
      charsBefore: RAW.length,
      charsAfter: saved[0]?.length ?? -1,
    });
    expect(audit.entries[0]).toMatchObject({
      action: 'notice.resanitize',
      targetType: 'notice',
      targetId: 'OP00312345',
      metadata: { changed: true },
    });
    expect(cache.invalidated).toEqual([['tenders']]);
  });

  it('writes nothing when the stored body is already what the sanitiser produces', async () => {
    const clean = resanitizePlan({ bodyHtml: null, bodyRaw: RAW }).after;
    const { service, saved, cache } = setup({ bodyHtml: clean, bodyRaw: RAW });
    const result = await service.resanitize('OP00312345', actor);
    expect(result.changed).toBe(false);
    expect(saved).toEqual([]);
    // Invalidated anyway: a first attempt may have committed and failed on Redis.
    expect(cache.invalidated).toEqual([['tenders']]);
  });

  it('is 404 for an unknown notice and changes nothing', async () => {
    const { service, audit, cache, transactions } = setup(null);
    await expect(service.resanitize('OP404', actor)).rejects.toMatchObject({ status: 404 });
    expect(audit.entries).toEqual([]);
    expect(cache.invalidated).toEqual([]);
    expect(transactions.rolledBack).toBe(1);
  });

  it('stores an empty sanitised body as null', () => {
    expect(resanitizePlan({ bodyHtml: '<p>x</p>', bodyRaw: '<script>x</script>' })).toEqual({
      after: null,
      changed: true,
      charsBefore: 8,
      charsAfter: 0,
    });
  });
});

describe('console notice and document rows', () => {
  it('derives the stage and the public link of a notice', () => {
    const row: NoticeRow = {
      id: 'EBRD-12345',
      source: 'ebrd',
      funderName: null,
      provenance: 'feed',
      noticeType: 'Invitation for Bids',
      noticeStatus: null,
      deadlineAt: new Date('2026-10-01T12:00:00Z'),
      country: 'Uzbekistan',
      countries: [],
      projectId: null,
      bidReference: null,
      title: null,
      noticeDate: '2026-09-01',
      deadlineDate: '2026-10-01',
      procurementMethodCode: null,
      category: 'supply',
      sanitizedChars: 10,
      rawChars: 12,
      lastSyncedAt: NOW,
      updatedAt: NOW,
      adbProjectUrl: null,
      sourceUrl: null,
    };
    expect(toConsoleNotice(row, NOW)).toMatchObject({
      stage: 'open',
      countries: ['Uzbekistan'],
      title: '',
      sourceUrl: 'https://ecepp.ebrd.com/delta/viewNotice.html?displayNoticeId=12345',
    });
  });

  it('maps fetch statuses to pipeline stages and back', () => {
    expect(documentStage('unreachable')).toBe('queued');
    expect(documentStage('no_text')).toBe('ready');
    expect(statusesForStages(['ready'])).toEqual(['fetched', 'no_text']);
    expect(statusesForStages(['indexing'])).toEqual([]);
  });
});
