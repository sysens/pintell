import { createRunStats } from '@pintell/sources';
import { describe, expect, it } from 'vitest';

import { FixedClock, MemoryLeaseStore, silentLogger, sourceNotice } from '../../testing/fakes.js';
import { MemoryNoticeStore, MemorySyncRunStore } from '../../testing/fakes-ingest.js';
import { NoticeWriter, type NoticeWriteResult } from './notice-writer.js';
import { exclusiveSync, runRecordedSync, syncLease } from './sync-session.js';

const NOW = new Date('2026-09-24T08:00:00.000Z');

function session() {
  const runs = new MemorySyncRunStore();
  const writer = new NoticeWriter(new MemoryNoticeStore(), new FixedClock(NOW));
  const options = {
    runs,
    source: 'worldbank' as const,
    trigger: 'schedule',
    stats: createRunStats('worldbank'),
    details: {},
    log: silentLogger(),
  };
  return { runs, writer, options };
}

describe('runRecordedSync', () => {
  it('hands on the batches a walk wrote before it failed, then fails the run', async () => {
    const { runs, writer, options } = session();
    const handedOn: (readonly NoticeWriteResult[])[] = [];
    const run = runRecordedSync(
      options,
      async (committed) => {
        committed.push(await writer.write([sourceNotice()], { listingRead: false }));
        throw new Error('socket hang up on page 2');
      },
      (committed) => {
        handedOn.push(committed);
        return Promise.resolve({ queued: committed.length });
      },
    );
    await expect(run).rejects.toThrow('socket hang up on page 2');
    // The retry would find this notice's hash unchanged and plan nothing for it.
    expect(handedOn.map((results) => results.flatMap((result) => result.created))).toEqual([
      [expect.objectContaining({ id: 'OP00000001' })],
    ]);
    expect(runs.finished.map((finished) => finished.status)).toEqual(['failed']);
  });

  it('keeps the walk’s own error when handing on fails as well', async () => {
    const { options } = session();
    const run = runRecordedSync(
      options,
      () => Promise.reject(new Error('listing unreachable')),
      () => Promise.reject(new Error('redis down')),
    );
    await expect(run).rejects.toThrow('listing unreachable');
  });

  it('reports what a finished walk handed on', async () => {
    const { writer, options } = session();
    const outcome = await runRecordedSync(
      options,
      async (committed) => {
        committed.push(await writer.write([sourceNotice()], { listingRead: false }));
      },
      (committed) => Promise.resolve({ batches: committed.length }),
    );
    expect(outcome.handedOn).toEqual({ batches: 1 });
    expect(outcome.results).toHaveLength(1);
  });
});

describe('exclusiveSync', () => {
  it('skips a walk of a source another replica is walking', async () => {
    const leases = new MemoryLeaseStore();
    await leases.acquire(syncLease('adb').key);
    let walked = false;
    const result = await exclusiveSync(leases, 'adb', silentLogger(), () => {
      walked = true;
      return Promise.resolve({});
    });
    expect(result).toEqual({ skipped: 'sync_in_progress', source: 'adb' });
    expect(walked).toBe(false);
  });

  it('frees the source once the walk ends, even when it failed', async () => {
    const leases = new MemoryLeaseStore();
    const failing = exclusiveSync(leases, 'ebrd', silentLogger(), () =>
      Promise.reject(new Error('ECEPP down')),
    );
    await expect(failing).rejects.toThrow('ECEPP down');
    expect(leases.taken).toEqual([syncLease('ebrd').key]);
    expect(leases.holders.size).toBe(0);
  });
});
