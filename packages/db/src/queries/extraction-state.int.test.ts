import type { ExtractionLayer, ExtractionRunStatus } from '@pintell/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { IT_DATABASE_URL, openItDatabase, rolledBack } from '../__fixtures__/it-database.js';
import type { DatabaseHandle, Executor } from '../client.js';
import { extractionRuns } from '../schema/compliance-runs.js';
import { documents, noticeDocuments } from '../schema/documents.js';
import { notices } from '../schema/tenders.js';
import { latestUsableDocumentArrivals, publicExtractionRuns } from './extraction-state.js';

// A month of its own, far from anything another suite writes.
const MAY = new Date('2031-05-10T10:00:00.000Z');
const REFUSED = 'IT-RUNS-REFUSED';
const BROKEN = 'IT-RUNS-BROKEN';
const MIXED = 'IT-RUNS-MIXED';
const ARRIVED = 'IT-RUNS-ARRIVED';
const hoursAfterMay = (hours: number): Date => new Date(MAY.getTime() + hours * 3_600_000);

/** The gateway's answer on every request from 2026-11-24 to 2026-12-01, as the worker stored it. */
const NO_BALANCE =
  'payment_required: 402 {"error":{"message":"Insufficient plan tokens or account balance.","type":"insufficient_funds"}}';

interface LayerReport {
  readonly layer: ExtractionLayer;
  readonly error: string | null;
}

function run(
  db: Executor,
  noticeId: string,
  status: ExtractionRunStatus,
  reports: readonly LayerReport[],
  minutes: number,
) {
  return db.insert(extractionRuns).values({
    noticeId,
    layers: reports.map((report) => report.layer),
    status,
    error: reports.find((report) => report.error !== null)?.error ?? null,
    stats: { layers: reports.map((report) => ({ ...report, notes: {}, proposals: 0 })) },
    createdAt: new Date(MAY.getTime() + minutes * 60_000),
  });
}

describe.skipIf(IT_DATABASE_URL === undefined)('the read history against PostgreSQL', () => {
  let handle: DatabaseHandle;

  beforeAll(async () => {
    handle = openItDatabase(2);
    await handle.db
      .insert(notices)
      .values(
        [REFUSED, BROKEN, MIXED, ARRIVED].map((id) => ({
          id,
          source: 'worldbank' as const,
          lastSyncedAt: MAY,
          noticeType: 'Request for Expression of Interest',
          title: 'x',
        })),
      )
      .onConflictDoNothing();
  });

  afterAll(async () => {
    await handle.close();
  });

  it('does not count a layer the account was refused at as a try', () =>
    rolledBack(handle.db, async (tx) => {
      // Three hourly sweeps during the outage: the rules ran, both model layers were refused.
      for (const minutes of [0, 60, 120]) {
        await run(
          tx,
          REFUSED,
          'degraded',
          [
            { layer: 'L1', error: null },
            { layer: 'L2', error: NO_BALANCE },
            { layer: 'L3', error: NO_BALANCE },
          ],
          minutes,
        );
      }
      // A sweep that tried the model layers alone and was refused leaves no trace.
      await run(
        tx,
        REFUSED,
        'failed',
        [
          { layer: 'L2', error: NO_BALANCE },
          { layer: 'L3', error: NO_BALANCE },
        ],
        180,
      );
      const runs = await publicExtractionRuns(tx, [REFUSED]);
      expect(runs).toHaveLength(3);
      for (const stored of runs) {
        expect(stored).toMatchObject({ layers: ['L1'], status: 'ok', failedLayers: [] });
      }
    }));

  it('still counts a failure that is the tender’s or the model’s', () =>
    rolledBack(handle.db, async (tx) => {
      for (const minutes of [0, 60, 120]) {
        await run(
          tx,
          BROKEN,
          'failed',
          [{ layer: 'L2', error: 'server_error: 502 Unable to read from stream' }],
          minutes,
        );
      }
      const runs = await publicExtractionRuns(tx, [BROKEN]);
      expect(runs).toHaveLength(3);
      for (const stored of runs) {
        expect(stored).toMatchObject({ layers: ['L2'], status: 'failed', failedLayers: ['L2'] });
      }
    }));

  it('keeps a real failure beside a refusal, and a read beside both', () =>
    rolledBack(handle.db, async (tx) => {
      await run(
        tx,
        MIXED,
        'degraded',
        [
          { layer: 'L1', error: null },
          { layer: 'L2', error: 'authentication: invalid x-api-key' },
          { layer: 'L3', error: 'invalid_output: The answer does not match the schema' },
        ],
        0,
      );
      await run(
        tx,
        MIXED,
        'degraded',
        [
          { layer: 'L2', error: 'permission_denied: 403 this key has no access' },
          { layer: 'L3', error: null },
        ],
        60,
      );
      const runs = await publicExtractionRuns(tx, [MIXED]);
      const byTime = runs.sort(
        (left, right) => left.createdAt.getTime() - right.createdAt.getTime(),
      );
      expect(byTime).toMatchObject([
        { layers: ['L1', 'L3'], status: 'degraded', failedLayers: ['L3'] },
        { layers: ['L3'], status: 'ok', failedLayers: [] },
      ]);
    }));

  it('reads a run with no layer reports as it is', () =>
    rolledBack(handle.db, async (tx) => {
      await tx.insert(extractionRuns).values({
        noticeId: BROKEN,
        layers: ['L1', 'L2'],
        status: 'failed',
        error: 'Error: connection lost',
        stats: {},
        createdAt: MAY,
      });
      expect(await publicExtractionRuns(tx, [BROKEN])).toMatchObject([
        { layers: ['L1', 'L2'], status: 'failed', failedLayers: [] },
      ]);
    }));

  it('dates a usable document by the later of its fetch and its link to the notice', () =>
    rolledBack(handle.db, async (tx) => {
      const usable = { status: 'fetched' as const, textChars: 900, fetchedAt: MAY };
      const rows = await tx
        .insert(documents)
        .values([
          // Captured long ago, linked again later: new to the notice when linked.
          { ...usable, origin: 'captured', sourceKey: 'it-arrival:held' },
          // Linked first, fetched later: new when fetched.
          {
            ...usable,
            origin: 'mirrored',
            url: 'https://it-arrival.example/late.pdf',
            urlHash: 'it-arrival-late',
            fetchedAt: hoursAfterMay(2),
          },
          // A cover page is not a usable document, however late it came.
          { ...usable, origin: 'captured', sourceKey: 'it-arrival:thin', textChars: 10 },
        ])
        .returning({ id: documents.id });
      const [held, late, thin] = rows.map((row) => row.id);
      if (held === undefined || late === undefined || thin === undefined) throw new Error('rows');
      await tx.insert(noticeDocuments).values([
        { noticeId: ARRIVED, documentId: held, discoveredAt: hoursAfterMay(3) },
        { noticeId: ARRIVED, documentId: late, discoveredAt: hoursAfterMay(1) },
        { noticeId: ARRIVED, documentId: thin, discoveredAt: hoursAfterMay(6) },
      ]);
      const arrived = await latestUsableDocumentArrivals(tx, [ARRIVED, BROKEN], 200);
      expect(arrived.get(ARRIVED)).toEqual(hoursAfterMay(3));
      expect(arrived.has(BROKEN)).toBe(false);
    }));
});
