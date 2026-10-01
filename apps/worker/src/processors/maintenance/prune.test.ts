import { pruneResultSchema } from '@pintell/contracts';
import { ingestScope } from '@pintell/domain/tenders';
import { describe, expect, it } from 'vitest';

import { RecordingCacheTags, testContext, testSettings } from '../../testing/fakes.js';
import { outOfScope, type PruneCandidate, pruneGate } from './prune.js';
import { PruneOutOfScopeHandler } from './prune-out-of-scope.handler.js';
import { type RemovedDocument, PruneStore } from './prune-store.js';

class MemoryPrune extends PruneStore {
  readonly deletedNotices: string[] = [];
  readonly deletedPartitions: string[] = [];

  constructor(private readonly rows: PruneCandidate[]) {
    super();
  }

  scan(afterId: string | null, limit: number): Promise<PruneCandidate[]> {
    const after = this.rows.filter((row) => afterId === null || row.id > afterId);
    return Promise.resolve(after.slice(0, limit));
  }

  deleteNotices(ids: readonly string[]): Promise<number> {
    this.deletedNotices.push(...ids);
    return Promise.resolve(ids.length);
  }

  deleteOrphanDocuments(): Promise<RemovedDocument[]> {
    return Promise.resolve([{ sha256: 'a'.repeat(64), storageKey: 'documents/aa/x.pdf' }]);
  }

  bytesStillReferenced(): Promise<boolean> {
    return Promise.resolve(false);
  }

  deleteOrphanProjects(): Promise<number> {
    return Promise.resolve(2);
  }

  countryPartitions(): Promise<{ readonly id: string; readonly country: string }[]> {
    return Promise.resolve([
      { id: 'country:India', country: 'India' },
      { id: 'country:Uzbekistan', country: 'Uzbekistan' },
    ]);
  }

  deletePartitions(ids: readonly string[]): Promise<number> {
    this.deletedPartitions.push(...ids);
    return Promise.resolve(ids.length);
  }
}

const rows: PruneCandidate[] = [
  { id: 'OP1', country: 'Uzbekistan', countries: ['Uzbekistan'] },
  { id: 'OP2', country: 'India', countries: ['India'] },
  { id: 'OP3', country: null, countries: [] },
  { id: 'OP4', country: 'Kyrgyzstan', countries: ['Kyrgyzstan'] },
  { id: 'OP5', country: 'Nepal', countries: ['Nepal', 'Tajikistan'] },
];

function setup(features = {}) {
  const store = new MemoryPrune(rows);
  const deletedObjects: string[] = [];
  const handler = new PruneOutOfScopeHandler(
    store,
    {
      deleteObject: (key: string) => {
        deletedObjects.push(key);
        return Promise.resolve();
      },
    },
    new RecordingCacheTags(),
    testSettings(features),
  );
  return { handler, store, deletedObjects };
}

describe('prune safety gate', () => {
  it('refuses without focus-only ingestion, and on an unknown group', () => {
    expect(pruneGate(ingestScope(null))).toEqual({ allowed: false, reason: 'focus_ingestion_off' });
    expect(pruneGate(ingestScope('atlantis'))).toEqual({ allowed: false, reason: 'unknown_group' });
    expect(pruneGate(ingestScope('cis_plus')).allowed).toBe(true);
  });

  it('keeps in-group notices (alternative spellings included) and notices with no country', () => {
    const gate = pruneGate(ingestScope('cis_plus'));
    if (!gate.allowed) {
      throw new Error('cis_plus is a known group');
    }
    const found = outOfScope(rows, gate.allows);
    expect(found.ids).toEqual(['OP2']);
    expect([...found.countries]).toEqual(['India']);
  });
});

describe('PruneOutOfScopeHandler', () => {
  it('refuses to run while ingestion is not restricted to the focus group', async () => {
    const { handler, store } = setup({ ingestFocusOnly: false });
    await expect(handler.handle({ apply: true, keepBlobs: false }, testContext())).resolves.toEqual(
      {
        refused: true,
        reason: 'focus_ingestion_off',
      },
    );
    expect(store.deletedNotices).toEqual([]);
  });

  it('reports without deleting unless apply is set', async () => {
    const { handler, store } = setup();
    const report = await handler.handle({ apply: false, keepBlobs: false }, testContext());
    expect(pruneResultSchema.parse(report)).toEqual({
      dryRun: true,
      group: 'cis_plus',
      scanned: 5,
      outOfScope: 1,
      countries: ['India'],
      keepBlobs: false,
    });
    expect(store.deletedNotices).toEqual([]);
    expect(store.deletedPartitions).toEqual([]);
  });

  it('deletes the notices, orphaned documents and bytes, and the departed partitions', async () => {
    const { handler, store, deletedObjects } = setup();
    const result = await handler.handle({ apply: true, keepBlobs: false }, testContext());
    expect(pruneResultSchema.parse(result)).toEqual(result);
    expect(store.deletedNotices).toEqual(['OP2']);
    expect(store.deletedPartitions).toEqual(['country:India']);
    expect(deletedObjects).toEqual(['documents/aa/x.pdf']);
    expect(result).toMatchObject({
      dryRun: false,
      removed: { notices: 1, documents: 1, blobs: 1, blobFailures: 0, projects: 2, partitions: 1 },
    });
  });

  it('keeps the bytes of removed documents when asked (legacy --keep-blobs)', async () => {
    const { handler, store, deletedObjects } = setup();
    const result = await handler.handle({ apply: true, keepBlobs: true }, testContext());
    expect(store.deletedNotices).toEqual(['OP2']);
    expect(deletedObjects).toEqual([]);
    expect(result).toMatchObject({ keepBlobs: true, removed: { documents: 1, blobs: 0 } });
  });
});
