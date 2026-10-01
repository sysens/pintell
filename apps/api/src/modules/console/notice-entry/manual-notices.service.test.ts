import {
  type ConsoleNoticeDetail,
  manualNoticeInputSchema,
  type NoticeSource,
} from '@pintell/contracts';
import type { DocumentLinkInput } from '@pintell/db';
import { describe, expect, it } from 'vitest';

import { AppError } from '../../../common/errors/app-error.js';
import {
  actor,
  AuditRecorder,
  CacheRecorder,
  FakeTransactions,
  NOW,
} from '../testing/console-fakes.js';
import type { ManualWrite } from './manual-notice-follow-ups.js';
import type { ManualNoticeContent } from './manual-notice-row.js';
import type { ManualNoticeState } from './manual-notices.repository.js';
import { ManualNoticesService, type ManualNoticeStore } from './manual-notices.service.js';

const input = (overrides: object = {}) =>
  manualNoticeInputSchema.parse({ title: 'Road supervision', country: 'Uzbekistan', ...overrides });

function state(overrides: Partial<ManualNoticeState> = {}): ManualNoticeState {
  return {
    id: 'MAN-7Q2K9D4XWE',
    source: 'other',
    provenance: 'manual',
    contentHash: null,
    category: 'unknown',
    categorySource: null,
    subcategory: null,
    consultingAudience: null,
    ...overrides,
  };
}

/** The notices table as a map; `raceOnInsert` makes the insert lose to a concurrent save. */
class MemoryNotices implements ManualNoticeStore {
  readonly rows = new Map<string, ManualNoticeState>();
  readonly written: { id: string; source: NoticeSource; content: ManualNoticeContent }[] = [];
  readonly links: { noticeId: string; links: readonly DocumentLinkInput[] }[] = [];
  readonly removedDocuments: string[] = [];
  raceOnInsert = false;
  uploads: string[] = [];
  readonly transactions = new FakeTransactions();
  readonly transaction = this.transactions.run;

  state(id: string): Promise<ManualNoticeState | null> {
    return Promise.resolve(this.rows.get(id) ?? null);
  }
  stateForUpdate(id: string): Promise<ManualNoticeState | null> {
    return this.state(id);
  }
  insert(row: {
    id: string;
    source: NoticeSource;
    createdByUserId: string;
    content: ManualNoticeContent;
  }): Promise<boolean> {
    if (this.raceOnInsert) {
      return Promise.resolve(false);
    }
    this.rows.set(row.id, state({ id: row.id, source: row.source }));
    this.written.push(row);
    return Promise.resolve(true);
  }
  update(id: string, source: NoticeSource, content: ManualNoticeContent): Promise<void> {
    this.written.push({ id, source, content });
    return Promise.resolve();
  }
  registerLinks(links: readonly DocumentLinkInput[], noticeId: string) {
    this.links.push({ noticeId, links });
    return Promise.resolve({
      createdIds: [],
      documentIds: links.map((_, index) => `doc-${index}`),
    });
  }
  uploadsOf(): Promise<string[]> {
    return Promise.resolve(this.uploads);
  }
  remove(id: string): Promise<boolean> {
    return Promise.resolve(this.rows.delete(id));
  }
  removeDocuments(ids: readonly string[]): Promise<void> {
    this.removedDocuments.push(...ids);
    return Promise.resolve();
  }
}

function setup() {
  const store = new MemoryNotices();
  const audit = new AuditRecorder();
  const cache = new CacheRecorder();
  const dispatched: ManualWrite[] = [];
  const discarded: string[] = [];
  const service = new ManualNoticesService(
    store,
    { detail: (id: string) => Promise.resolve({ id } as ConsoleNoticeDetail) },
    {
      dispatch: (write: ManualWrite) => {
        dispatched.push(write);
        return Promise.resolve({ queued: ['classify'], failed: [] });
      },
    },
    {
      discard: (ids: readonly string[]) => {
        discarded.push(...ids);
        return Promise.resolve();
      },
    },
    audit,
    cache,
  );
  return { service, store, audit, cache, dispatched, discarded };
}

async function rejection<Value>(promise: Promise<Value>): Promise<AppError> {
  const caught = await promise.then(
    () => null,
    (error: Error) => error,
  );
  if (!(caught instanceof AppError)) {
    throw new Error('Expected an AppError');
  }
  return caught;
}

describe('ManualNoticesService.create', () => {
  it('gives a synced bank’s notice the id its sync writes, audits and hands it on', async () => {
    const { service, store, audit, cache, dispatched } = setup();
    const saved = await service.create(
      input({
        source: 'adb',
        bankNoticeNumber: '120545',
        documentLinks: [{ url: 'https://a.test/tor.pdf', kind: 'tor' }],
      }),
      actor,
      NOW,
    );
    expect(saved).toEqual({
      notice: { id: 'ADB-CSRN-120545' },
      followUps: { queued: ['classify'], failed: [] },
    });
    expect(store.written[0]).toMatchObject({ id: 'ADB-CSRN-120545', source: 'adb' });
    expect(store.links[0]?.links[0]).toMatchObject({ url: 'https://a.test/tor.pdf', kind: 'tor' });
    expect(audit.actions()).toEqual(['notice.create']);
    expect(cache.invalidated).toEqual([['tenders']]);
    expect(dispatched[0]).toMatchObject({
      created: true,
      unclassified: true,
      fetchDocumentIds: ['doc-0'],
      notice: { id: 'ADB-CSRN-120545', countries: ['Uzbekistan'] },
    });
  });

  it('takes a fresh MAN- id without a bank number', async () => {
    const { service, store } = setup();
    await service.create(input({ source: 'other', funderName: 'UNDP' }), actor, NOW);
    expect(store.written[0]?.id).toMatch(/^MAN-[0-9A-Z]{10}$/);
    expect(store.written[0]?.content.funderName).toBe('UNDP');
  });

  it('refuses an id already held with 409, before and after the insert race', async () => {
    const { service, store, cache } = setup();
    store.rows.set('EBRD-51234', state({ id: 'EBRD-51234', source: 'ebrd', provenance: 'feed' }));
    const held = await rejection(
      service.create(input({ source: 'ebrd', bankNoticeNumber: '51234' }), actor, NOW),
    );
    expect(held).toMatchObject({ code: 'duplicate_notice', status: 409 });
    expect(held.message).toContain('EBRD-51234');
    store.raceOnInsert = true;
    const raced = await rejection(
      service.create(input({ source: 'ebrd', bankNoticeNumber: '60000' }), actor, NOW),
    );
    expect(raced).toMatchObject({ code: 'duplicate_notice' });
    expect(store.transactions.rolledBack).toBe(1);
    expect(cache.invalidated).toEqual([]);
  });

  it('refuses a number that bank does not use', async () => {
    const { service } = setup();
    const refused = await rejection(
      service.create(input({ source: 'worldbank', bankNoticeNumber: 'P123456' }), actor, NOW),
    );
    expect(refused).toMatchObject({ code: 'invalid', fields: [{ path: 'bankNoticeNumber' }] });
  });
});

describe('ManualNoticesService.update and remove', () => {
  it('rewrites a manual notice and plans it as an update', async () => {
    const { service, store, audit, dispatched } = setup();
    store.rows.set('MAN-7Q2K9D4XWE', state());
    await service.update('MAN-7Q2K9D4XWE', input({ category: 'it' }), actor, NOW);
    expect(store.written[0]?.content).toMatchObject({ category: 'it', categorySource: 'manual' });
    expect(audit.actions()).toEqual(['notice.update']);
    expect(dispatched[0]).toMatchObject({ created: false, unclassified: false });
  });

  it('leaves bank notices read-only here, and a missing one not found', async () => {
    const { service, store } = setup();
    store.rows.set(
      'OP00459233',
      state({ id: 'OP00459233', source: 'worldbank', provenance: 'feed' }),
    );
    const edit = await rejection(service.update('OP00459233', input(), actor, NOW));
    expect(edit).toMatchObject({ code: 'conflict', status: 409 });
    const removal = await rejection(service.remove('OP00459233', actor));
    expect(removal).toMatchObject({ code: 'conflict' });
    const missing = await rejection(service.update('MAN-NONE', input(), actor, NOW));
    expect(missing).toMatchObject({ code: 'not_found' });
    expect(store.rows.has('OP00459233')).toBe(true);
  });

  it('keeps the id: a bank notice its bank and number, a MAN- notice no bank number', async () => {
    const { service, store } = setup();
    store.rows.set('ADB-CSRN-120545', state({ id: 'ADB-CSRN-120545', source: 'adb' }));
    store.rows.set('MAN-7Q2K9D4XWE', state());
    const moved = await rejection(
      service.update('ADB-CSRN-120545', input({ source: 'ebrd' }), actor, NOW),
    );
    expect(moved.fields).toEqual([{ path: 'source', code: 'immutable' }]);
    const renumbered = await rejection(
      service.update(
        'ADB-CSRN-120545',
        input({ source: 'adb', bankNoticeNumber: '999' }),
        actor,
        NOW,
      ),
    );
    expect(renumbered.fields).toEqual([{ path: 'bankNoticeNumber', code: 'immutable' }]);
    await expect(
      service.update(
        'ADB-CSRN-120545',
        input({ source: 'adb', bankNoticeNumber: '120545' }),
        actor,
        NOW,
      ),
    ).resolves.toBeDefined();
    const numbered = await rejection(
      service.update('MAN-7Q2K9D4XWE', input({ source: 'adb', bankNoticeNumber: '1' }), actor, NOW),
    );
    expect(numbered.fields).toEqual([{ path: 'bankNoticeNumber', code: 'immutable' }]);
  });

  it('removes a manual notice with the files uploaded for it, and is idempotent', async () => {
    const { service, store, audit, cache, discarded } = setup();
    store.rows.set('MAN-7Q2K9D4XWE', state());
    store.uploads = ['upload-1'];
    await service.remove('MAN-7Q2K9D4XWE', actor);
    expect(store.rows.has('MAN-7Q2K9D4XWE')).toBe(false);
    expect(store.removedDocuments).toEqual(['upload-1']);
    expect(discarded).toEqual(['upload-1']);
    expect(audit.actions()).toEqual(['notice.delete']);
    expect(cache.invalidated).toEqual([['tenders']]);
    await expect(service.remove('MAN-7Q2K9D4XWE', actor)).resolves.toBeUndefined();
    expect(audit.actions()).toEqual(['notice.delete']);
  });
});
