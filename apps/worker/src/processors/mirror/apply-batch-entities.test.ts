import { awardPricePartsSchema } from '@ifi/contracts';
import { sampleAward } from '@ifi/sdk/testing';
import { awardPricePartsSchema as pintellPriceParts } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { applyBatch } from './apply-batch.js';
import {
  NOTICE_ID,
  noticeChange,
  noticeDocument,
  NOW,
  storedDocument,
  storedNotice,
  TOR_ID,
  upsert,
} from './__fixtures__/feed-samples.js';
import { MemoryMirrorStore } from './__fixtures__/memory-store.js';
import type { FeedChange } from './feed.js';

async function apply(store: MemoryMirrorStore, changes: readonly FeedChange[]) {
  return store.transaction((tx) => applyBatch(tx, changes, NOW));
}
describe('applyBatch: deletes, awards, people and what it cannot apply', () => {
  it('keeps a deleted notice the product references, and deletes one it does not', async () => {
    const store = new MemoryMirrorStore();
    store.data.notices.set('KEEP', storedNotice({ id: 'KEEP' }));
    store.data.notices.set('DROP', storedNotice({ id: 'DROP' }));
    store.data.notices.set(
      'MAN-0000000001',
      storedNotice({ id: 'MAN-0000000001', provenance: 'manual' }),
    );
    store.data.references.set('KEEP', ['requirements', 'chat_conversations']);
    const outcome = await apply(store, [
      { kind: 'delete', seq: '1', id: 'KEEP', entity: 'notice' },
      { kind: 'delete', seq: '2', id: 'DROP', entity: 'notice' },
      { kind: 'delete', seq: '3', id: 'MAN-0000000001', entity: 'notice' },
      { kind: 'delete', seq: '4', id: 'NEVER-HELD', entity: 'notice' },
    ]);
    expect(store.data.notices.get('KEEP')?.upstreamDeletedAt).toEqual(NOW);
    expect(store.data.notices.has('DROP')).toBe(false);
    expect(store.data.notices.get('MAN-0000000001')?.upstreamDeletedAt).toBeUndefined();
    expect(outcome.kept.map((item) => [item.entityId, item.local])).toEqual([
      ['KEEP', 'referenced by requirements, chat_conversations'],
      ['MAN-0000000001', 'manual'],
    ]);
  });

  it('keeps a deleted document a requirement quotes, by the recorded mapping', async () => {
    const store = new MemoryMirrorStore();
    const mine = storedDocument({ ifiId: TOR_ID });
    store.data.documents.set(mine.id ?? '', mine);
    store.data.references.set(mine.id ?? '', ['requirements']);
    const outcome = await apply(store, [
      { kind: 'delete', seq: '1', id: TOR_ID, entity: 'document' },
    ]);
    expect(store.data.documents.has(mine.id ?? '')).toBe(true);
    expect(outcome.kept).toHaveLength(1);
    store.data.references.clear();
    await apply(store, [{ kind: 'delete', seq: '2', id: TOR_ID, entity: 'document' }]);
    expect(store.data.documents.has(mine.id ?? '')).toBe(false);
  });

  it('waits for an award notice within the batch, and reports one that never comes', async () => {
    const store = new MemoryMirrorStore();
    const award = sampleAward({ id: NOTICE_ID, noticeId: NOTICE_ID });
    const orphan = sampleAward({ id: 'OP00000001', noticeId: 'OP00000001' });
    const outcome = await apply(store, [
      upsert({ entity: 'award', data: award }, NOTICE_ID, '1'),
      upsert({ entity: 'award', data: orphan }, orphan.id, '2'),
      noticeChange({ documents: [] }, '3'),
    ]);
    expect(store.data.awards.get(NOTICE_ID)).toMatchObject({ contractPrice: '1250000.00' });
    expect(store.data.bidders.get(NOTICE_ID)).toHaveLength(1);
    expect(outcome.conflicts.map((item) => item.entityId)).toEqual(['OP00000001']);
  });

  it('stores the price parts the feed sends, and clears them when it sends none (OP00082726)', async () => {
    const store = new MemoryMirrorStore();
    const base = sampleAward({ id: NOTICE_ID, noticeId: NOTICE_ID });
    const parts = {
      bidPriceOpening: [{ currency: 'UZS', amount: '103663626810.00' }],
      evaluatedPrice: [{ currency: 'UZS', amount: '94239627770.40' }],
      contractPrice: [
        { currency: 'USD', amount: '9526957.95' },
        { currency: 'UZS', amount: '20732732614.47' },
      ],
    };
    const priced = {
      ...base,
      currency: 'UZS',
      contractPrice: null,
      priceParts: parts,
      bidders: base.bidders.map((bidder) => ({ ...bidder, priceParts: parts })),
    };
    await apply(store, [
      upsert({ entity: 'award', data: priced }, NOTICE_ID, '1'),
      noticeChange({ documents: [] }, '2'),
    ]);
    expect(store.data.awards.get(NOTICE_ID)).toMatchObject({
      contractPrice: null,
      priceParts: parts,
    });
    expect(store.data.bidders.get(NOTICE_ID)?.[0]).toMatchObject({ priceParts: parts });
    await apply(store, [upsert({ entity: 'award', data: base }, NOTICE_ID, '3')]);
    expect(store.data.awards.get(NOTICE_ID)).toMatchObject({ priceParts: null });
    expect(store.data.bidders.get(NOTICE_ID)?.[0]).toMatchObject({ priceParts: null });
  });

  it('keeps the code the bank printed beside a currency the feed corrected (OP00039018)', async () => {
    const store = new MemoryMirrorStore();
    const base = sampleAward({ id: NOTICE_ID, noticeId: NOTICE_ID });
    const corrected = { currency: 'BYR', amount: '176761620000.00', printedCurrency: 'BYN' };
    const parts = awardPricePartsSchema.parse({
      bidPriceOpening: [{ currency: 'USD', amount: '8800000.00' }],
      evaluatedPrice: [],
      contractPrice: [corrected],
    });
    expect(parts.contractPrice).toEqual([corrected]);
    await apply(store, [
      upsert({ entity: 'award', data: { ...base, priceParts: parts } }, NOTICE_ID, '1'),
      noticeChange({ documents: [] }, '2'),
    ]);
    expect(store.data.awards.get(NOTICE_ID)?.priceParts?.contractPrice).toEqual([corrected]);
    expect(pintellPriceParts.parse(parts).contractPrice).toEqual([corrected]);
  });

  it('leaves team-lead enrichment and supplier websites alone', async () => {
    const store = new MemoryMirrorStore();
    store.data.teamLeads.set('a-lead', {
      slug: 'a-lead',
      name: 'Old Name',
      email: 'lead@worldbank.org',
    });
    store.data.notices.set(NOTICE_ID, storedNotice());
    store.data.awards.set(NOTICE_ID, {
      noticeId: NOTICE_ID,
      parserVersion: 0,
      supplierWebsite: 'https://x.example',
    });
    await apply(store, [
      upsert(
        {
          entity: 'team_lead',
          data: {
            slug: 'a-lead',
            name: 'A. Lead',
            title: null,
            bio: null,
            bankPageUrl: null,
            photoUrl: null,
            updatedAt: NOW.toISOString(),
          },
        },
        'a-lead',
      ),
      upsert(
        { entity: 'award', data: sampleAward({ id: NOTICE_ID, noticeId: NOTICE_ID }) },
        NOTICE_ID,
      ),
    ]);
    expect(store.data.teamLeads.get('a-lead')).toMatchObject({
      name: 'A. Lead',
      email: 'lead@worldbank.org',
    });
    expect(store.data.awards.get(NOTICE_ID)).toMatchObject({
      supplierWebsite: 'https://x.example',
      parserVersion: 1,
    });
  });

  it('reports what it cannot apply instead of guessing', async () => {
    const store = new MemoryMirrorStore();
    store.data.logos.set('worldbank', 'c'.repeat(64));
    const outcome = await apply(store, [
      {
        kind: 'skipped',
        seq: '1',
        id: 'x',
        entity: 'tender_rule',
        reason: 'unknown_entity',
        detail: null,
      },
      noticeChange({
        documents: [
          noticeDocument({
            id: '0199f3c2-0000-7000-8000-000000000001',
            url: null,
            origin: 'mirrored',
          }),
        ],
      }),
      upsert(
        {
          entity: 'source_logo',
          data: {
            source: 'worldbank',
            contentType: 'image/png',
            byteSize: 10,
            sha256: 'd'.repeat(64),
            originUrl: 'https://www.worldbank.org',
            updatedAt: NOW.toISOString(),
          },
        },
        'worldbank',
      ),
    ]);
    expect(outcome.conflicts.map((item) => [item.entity, item.field])).toEqual([
      ['tender_rule', 'unknown_entity'],
      ['document', 'apply_conflict'],
      ['source_logo', 'sha256'],
    ]);
    expect(store.data.logos.get('worldbank')).toBe('c'.repeat(64));
  });
});
