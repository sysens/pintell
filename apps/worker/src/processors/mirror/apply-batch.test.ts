import { urlKey } from '@pintell/documents/fetch';
import { describe, expect, it } from 'vitest';

import { applyBatch } from './apply-batch.js';
import {
  documentChange,
  documentState,
  NOTICE_ID,
  noticeChange,
  noticeDocument,
  NOW,
  storedDocument,
  storedNotice,
  TOR_ID,
  TOR_SHA,
} from './__fixtures__/feed-samples.js';
import { MemoryMirrorStore } from './__fixtures__/memory-store.js';
import type { FeedChange } from './feed.js';

/** Another aggregator document id. */
const OTHER_ID = '0199f3c2-7a3e-7cc1-9a51-2b7f3b1a4d11';

async function apply(store: MemoryMirrorStore, changes: readonly FeedChange[]) {
  return store.transaction((tx) => applyBatch(tx, changes, NOW));
}

describe('applyBatch', () => {
  it('stores a new notice, a placeholder for its document, and the link; the document change brings the text', async () => {
    const store = new MemoryMirrorStore();
    const outcome = await apply(store, [noticeChange(), documentChange()]);
    expect(outcome.created.map((notice) => notice.id)).toEqual([NOTICE_ID]);
    expect(store.data.notices.get(NOTICE_ID)).toMatchObject({
      provenance: 'feed',
      categorySource: 'rules',
    });
    expect(store.data.documents.get(TOR_ID)).toMatchObject({
      ifiId: TOR_ID,
      origin: 'mirrored',
      urlHash: urlKey('https://documents.example.org/tor.pdf'),
      status: 'fetched',
      sha256: TOR_SHA,
    });
    // Bytes are copied on demand (document-bytes.handler.ts), never assumed.
    expect(store.data.documents.get(TOR_ID)?.storageKey ?? null).toBeNull();
    expect(store.data.texts.get(TOR_ID)?.text).toBe('Hello world');
    expect(store.data.links.get(NOTICE_ID)).toEqual([
      { documentId: TOR_ID, kind: 'tor', linkText: 'Terms of Reference' },
    ]);
    expect(outcome.readableDocuments).toEqual([TOR_ID]);
    expect(store.data.inherited).toEqual([NOTICE_ID]);
  });

  it('changes nothing when the same batch is applied again', async () => {
    const store = new MemoryMirrorStore();
    const batch = [noticeChange(), documentChange()];
    await apply(store, batch);
    const before = structuredClone(store.data);
    const again = await apply(store, batch);
    expect(again.created).toEqual([]);
    expect(again.updated).toEqual([]);
    expect(again.readableDocuments).toEqual([]);
    expect({ ...store.data, inherited: [] }).toEqual({ ...before, inherited: [] });
  });

  it('drops NUL bytes from the text and its spans, which Postgres text cannot store', async () => {
    const store = new MemoryMirrorStore();
    const base = documentState();
    const nul = (value: string) => value.replace(' ', '\u0000 ');
    const text =
      base.text === null
        ? null
        : {
            ...base.text,
            text: nul(base.text.text),
            spans: base.text.spans.map((span) => ({ ...span, text: nul(span.text) })),
          };
    await apply(store, [noticeChange(), documentChange({ text })]);
    const stored = store.data.texts.get(TOR_ID);
    expect(stored?.text).toBe('Hello world');
    expect(stored?.spans.map((span) => span.text)).toEqual(['Hello world']);
  });

  it('keeps Pintell ids: a document Pintell harvested is mapped, not duplicated', async () => {
    const store = new MemoryMirrorStore();
    const mine = storedDocument();
    store.data.documents.set(mine.id ?? '', mine);
    await apply(store, [noticeChange(), documentChange()]);
    expect([...store.data.documents.keys()]).toEqual([mine.id]);
    expect(store.data.documents.get(mine.id ?? '')).toMatchObject({
      ifiId: TOR_ID,
      storageKey: mine.storageKey,
    });
    expect(store.data.links.get(NOTICE_ID)?.map((link) => link.documentId)).toEqual([mine.id]);
  });

  it('matches a captured file by its bytes and forgets stored bytes of an older version', async () => {
    const store = new MemoryMirrorStore();
    const captured = storedDocument({
      url: null,
      urlHash: null,
      origin: 'captured',
      sourceKey: 'adb:csrn:1:tor',
    });
    store.data.documents.set(captured.id ?? '', captured);
    await apply(store, [documentChange({ url: null, origin: 'captured' })]);
    expect(store.data.documents.get(captured.id ?? '')).toMatchObject({
      ifiId: TOR_ID,
      sourceKey: 'adb:csrn:1:tor',
    });
    await apply(store, [documentChange({ url: null, origin: 'captured', sha256: 'b'.repeat(64) })]);
    expect(store.data.documents.get(captured.id ?? '')).toMatchObject({
      sha256: 'b'.repeat(64),
      storageKey: null,
    });
  });

  it('never overwrites what Pintell owns: provenance, a manual category, an operator link, an upload', async () => {
    const store = new MemoryMirrorStore();
    store.data.notices.set(
      NOTICE_ID,
      storedNotice({
        provenance: 'manual',
        createdByUserId: 'user_1',
        category: 'construction',
        categorySource: 'manual',
      }),
    );
    store.data.documents.set('upload', {
      origin: 'uploaded',
      ownerOrganizationId: 'org_1',
      status: 'fetched',
      kind: 'other',
      textChars: 0,
    });
    store.data.documents.set('console', {
      origin: 'captured',
      sourceKey: 'console:1',
      status: 'fetched',
      kind: 'tor',
      textChars: 0,
    });
    store.data.links.set(NOTICE_ID, [
      { documentId: 'upload', kind: 'other', linkText: null },
      { documentId: 'console', kind: 'tor', linkText: null },
    ]);
    await apply(store, [noticeChange({ documents: [] })]);
    expect(store.data.notices.get(NOTICE_ID)).toMatchObject({
      provenance: 'manual',
      createdByUserId: 'user_1',
      category: 'construction',
      categorySource: 'manual',
      title: 'Consulting services for road maintenance',
    });
    expect(store.data.links.get(NOTICE_ID)?.map((link) => link.documentId)).toEqual([
      'upload',
      'console',
    ]);
  });

  it('removes a feed notice link the feed no longer lists, but keeps an upload linked to it', async () => {
    const store = new MemoryMirrorStore();
    await apply(store, [noticeChange()]);
    store.data.documents.set('upload', {
      origin: 'uploaded',
      ownerOrganizationId: 'org_1',
      status: 'fetched',
      kind: 'other',
      textChars: 0,
    });
    store.data.links.get(NOTICE_ID)?.push({ documentId: 'upload', kind: 'other', linkText: null });
    await apply(store, [noticeChange({ documents: [] }, '9')]);
    expect(store.data.links.get(NOTICE_ID)).toEqual([
      { documentId: 'upload', kind: 'other', linkText: null },
    ]);
  });

  it('counts a notice as updated only when its content moved', async () => {
    const store = new MemoryMirrorStore();
    store.data.notices.set(NOTICE_ID, storedNotice());
    const same = await apply(store, [
      noticeChange({ contentChangedAt: '2026-10-02T08:00:00.000Z' }),
    ]);
    expect(same.updated).toEqual([]);
    const moved = await apply(store, [
      noticeChange({ contentChangedAt: '2026-10-20T08:00:00.000Z' }),
    ]);
    expect(moved.updated.map((notice) => notice.id)).toEqual([NOTICE_ID]);
  });

  it('reports, not aborts, a new document whose URL a row kept for another aggregator id holds', async () => {
    const store = new MemoryMirrorStore();
    const kept = storedDocument({ ifiId: OTHER_ID });
    store.data.documents.set(kept.id ?? '', kept);
    const outcome = await apply(store, [documentChange()]);
    expect([...store.data.documents.keys()]).toEqual([kept.id]);
    expect(store.data.documents.get(kept.id ?? '')?.ifiId).toBe(OTHER_ID);
    expect(outcome.conflicts).toMatchObject([
      { entity: 'document', entityId: TOR_ID, field: 'apply_conflict' },
    ]);
  });

  it('gives one stored row to one aggregator id when two share its URL, and links the notice once', async () => {
    const store = new MemoryMirrorStore();
    const mine = storedDocument();
    store.data.documents.set(mine.id ?? '', mine);
    const outcome = await apply(store, [
      noticeChange({ documents: [noticeDocument(), noticeDocument({ id: OTHER_ID })] }),
    ]);
    // The first keeps the row; the second is the same page and links to it.
    expect(store.data.documents.get(mine.id ?? '')?.ifiId).toBe(TOR_ID);
    expect([...store.data.documents.keys()]).toEqual([mine.id]);
    expect(store.data.links.get(NOTICE_ID)?.map((link) => link.documentId)).toEqual([mine.id]);
    expect(outcome.conflicts).toEqual([]);
  });

  it('links a notice to the row holding its URL under another aggregator id, without remapping it', async () => {
    const store = new MemoryMirrorStore();
    // `https://www.cepo.cd` mapped first; a later notice spells it `https://www.cepo.cd/`.
    const held = storedDocument({ ifiId: OTHER_ID });
    store.data.documents.set(held.id ?? '', held);
    const outcome = await apply(store, [noticeChange()]);
    expect(store.data.documents.get(held.id ?? '')?.ifiId).toBe(OTHER_ID);
    expect([...store.data.documents.keys()]).toEqual([held.id]);
    expect(store.data.links.get(NOTICE_ID)?.map((link) => link.documentId)).toEqual([held.id]);
    expect(outcome.conflicts).toEqual([]);
  });
});
