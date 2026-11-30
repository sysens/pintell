import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

import { sampleAward } from '@ifi/sdk/testing';
import { createDatabase, type DatabaseHandle, type Transaction } from '@pintell/db';
import { urlKey } from '@pintell/documents/fetch';
import {
  awardBidders,
  contractAwards,
  documents,
  documentSpans,
  isOpportunityNotice,
  mirrorDiscrepancies,
  noticeDocuments,
  notices,
  noticeSummaries,
  teamLeads,
} from '@pintell/db/schema';
import { and, eq, TransactionRollbackError } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { applyBatch } from './apply-batch.js';
import { DrizzleMirrorTx } from './drizzle-writes.js';
import {
  documentChange,
  NOTICE_ID,
  noticeChange,
  NOW,
  TOR_ID,
  TOR_URL,
  upsert,
} from './__fixtures__/feed-samples.js';

// The Drizzle store against a real PostgreSQL: a throwaway database on the
// TEST_DATABASE_URL server, migrated from packages/db/migrations and dropped
// afterwards (as the db package's integration run does). Every test runs in a
// transaction that is rolled back. Skipped when TEST_DATABASE_URL is unset.
const SERVER_URL = (process.env.TEST_DATABASE_URL ?? '').trim();
const MIGRATIONS = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  '..',
  'packages',
  'db',
  'migrations',
);

class Rollback extends Error {}

describe.skipIf(SERVER_URL === '')('the Drizzle mirror store (PostgreSQL)', () => {
  const name = `pintell_mirror_it_${randomBytes(4).toString('hex')}`;
  let server: DatabaseHandle;
  let handle: DatabaseHandle;

  beforeAll(async () => {
    server = createDatabase({ url: SERVER_URL, maxConnections: 1 });
    await server.sql`create database ${server.sql(name)}`;
    const url = new URL(SERVER_URL);
    url.pathname = `/${name}`;
    handle = createDatabase({ url: url.toString(), maxConnections: 2 });
    await migrate(handle.db, { migrationsFolder: MIGRATIONS });
  }, 120_000);

  afterAll(async () => {
    await handle.close();
    await server.sql`drop database if exists ${server.sql(name)} with (force)`;
    await server.close();
  });

  async function rolledBack(
    work: (tx: DrizzleMirrorTx, db: Transaction) => Promise<void>,
  ): Promise<void> {
    try {
      await handle.db.transaction(async (db) => {
        await work(new DrizzleMirrorTx(db), db);
        throw new Rollback();
      });
    } catch (error) {
      if (!(error instanceof Rollback) && !(error instanceof TransactionRollbackError)) {
        throw error;
      }
    }
  }

  it('applies a notice, its document, link, text and spans, and replays without change', async () => {
    await rolledBack(async (tx, db) => {
      const batch = [noticeChange(), documentChange()];
      await applyBatch(tx, batch, NOW);
      const again = await applyBatch(tx, batch, NOW);
      expect(again.created).toEqual([]);
      expect(again.readableDocuments).toEqual([]);
      const [document] = await db.select().from(documents).where(eq(documents.id, TOR_ID));
      expect(document).toMatchObject({
        ifiId: TOR_ID,
        url: TOR_URL,
        status: 'fetched',
        textChars: 11,
      });
      const spans = await db
        .select()
        .from(documentSpans)
        .where(eq(documentSpans.documentId, TOR_ID));
      expect(spans).toHaveLength(1);
      const links = await db
        .select()
        .from(noticeDocuments)
        .where(eq(noticeDocuments.noticeId, NOTICE_ID));
      expect(links).toMatchObject([{ documentId: TOR_ID, kind: 'tor' }]);
    });
  });

  it('maps a document Pintell harvested under its own id, by URL', async () => {
    await rolledBack(async (tx, db) => {
      const mine = '11111111-1111-4111-8111-111111111111';
      const urlHash = urlKey(TOR_URL);
      await db.insert(documents).values({ id: mine, url: TOR_URL, urlHash, origin: 'mirrored' });
      const resolved = await tx.resolveDocuments([{ ifiId: TOR_ID, urlHash, sha256: null }]);
      expect(resolved.get(TOR_ID)).toMatchObject({ matchedBy: 'url', local: { id: mine } });
    });
  });

  it('reports a new document whose URL a row kept for another id holds, in the batch', async () => {
    await rolledBack(async (tx, db) => {
      const other = '0199f3c2-7a3e-7cc1-9a51-2b7f3b1a4d11';
      await db.insert(documents).values({
        id: '11111111-1111-4111-8111-111111111111',
        url: TOR_URL,
        urlHash: urlKey(TOR_URL),
        origin: 'mirrored',
        ifiId: other,
      });
      // The partial unique index on the URL hash, not the id: before, this aborted the batch.
      const outcome = await applyBatch(tx, [documentChange()], NOW);
      expect(outcome.conflicts).toMatchObject([{ entity: 'document', entityId: TOR_ID }]);
      await tx.writeDiscrepancies(outcome.conflicts, NOW);
      const recorded = await db
        .select()
        .from(mirrorDiscrepancies)
        .where(eq(mirrorDiscrepancies.entityId, TOR_ID));
      expect(recorded).toHaveLength(1);
    });
  });

  it('links a notice to the row holding its URL under another id, the row unchanged', async () => {
    await rolledBack(async (tx, db) => {
      const held = '11111111-1111-4111-8111-111111111111';
      const other = '0199f3c2-7a3e-7cc1-9a51-2b7f3b1a4d11';
      const urlHash = urlKey(TOR_URL) ?? '';
      await db
        .insert(documents)
        .values({ id: held, url: TOR_URL, urlHash, origin: 'mirrored', ifiId: other });
      expect(await tx.documentHoldingUrl(urlHash)).toBe(held);
      const outcome = await applyBatch(tx, [noticeChange()], NOW);
      expect(outcome.conflicts).toEqual([]);
      const links = await db
        .select()
        .from(noticeDocuments)
        .where(eq(noticeDocuments.noticeId, NOTICE_ID));
      expect(links.map((link) => link.documentId)).toEqual([held]);
      const [row] = await db.select().from(documents).where(eq(documents.id, held));
      expect(row?.ifiId).toBe(other);
    });
  });

  it('names the product rows that keep a deleted notice', async () => {
    await rolledBack(async (tx, db) => {
      await applyBatch(tx, [noticeChange({ documents: [] })], NOW);
      await db
        .insert(noticeSummaries)
        .values({ noticeId: NOTICE_ID, scopeSummary: 'Road maintenance' });
      expect((await tx.noticeReferences([NOTICE_ID])).get(NOTICE_ID)).toEqual(['notice_summaries']);
      const outcome = await applyBatch(
        tx,
        [{ kind: 'delete', seq: '2', id: NOTICE_ID, entity: 'notice' }],
        NOW,
      );
      expect(outcome.kept).toHaveLength(1);
      const [kept] = await db.select().from(notices).where(eq(notices.id, NOTICE_ID));
      expect(kept?.upstreamDeletedAt).toEqual(NOW);
      // A withdrawn notice is no opportunity any more (open lists, digests, reminders).
      const opportunity = () =>
        db
          .select({ id: notices.id })
          .from(notices)
          .where(and(eq(notices.id, NOTICE_ID), isOpportunityNotice()));
      expect(await opportunity()).toEqual([]);
      await db.update(notices).set({ upstreamDeletedAt: null }).where(eq(notices.id, NOTICE_ID));
      expect(await opportunity()).toEqual([{ id: NOTICE_ID }]);
    });
  });

  it('keeps Pintell-only columns on upserts of awards and team leads', async () => {
    await rolledBack(async (tx, db) => {
      await applyBatch(tx, [noticeChange({ documents: [] })], NOW);
      await db.insert(teamLeads).values({
        slug: 'a-lead',
        name: 'Old',
        email: 'lead@worldbank.org',
        emailSource: 'verified',
      });
      await db
        .insert(contractAwards)
        .values({ noticeId: NOTICE_ID, parserVersion: 0, supplierWebsite: 'https://x.example' });
      await applyBatch(
        tx,
        [
          upsert(
            { entity: 'award', data: sampleAward({ id: NOTICE_ID, noticeId: NOTICE_ID }) },
            NOTICE_ID,
          ),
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
        ],
        NOW,
      );
      const [award] = await db
        .select()
        .from(contractAwards)
        .where(eq(contractAwards.noticeId, NOTICE_ID));
      expect(award).toMatchObject({ parserVersion: 1, supplierWebsite: 'https://x.example' });
      expect(
        await db.select().from(awardBidders).where(eq(awardBidders.noticeId, NOTICE_ID)),
      ).toHaveLength(1);
      const [lead] = await db.select().from(teamLeads).where(eq(teamLeads.slug, 'a-lead'));
      expect(lead).toMatchObject({ name: 'A. Lead', email: 'lead@worldbank.org' });
    });
  });
});
