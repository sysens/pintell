import { TRANSCRIPTION_QUEUED_PREFIX } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  FixedClock,
  RecordingJobProducer,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import type { DocumentReadScope } from '../shared/focus.js';
import type { LinkedFile, ScopeNotice } from './public-scan-rules.js';
import { PublicScanStore } from './public-scan-store.js';
import { PublicScanSweep } from './public-scan-sweep.js';

const NOW = new Date('2026-12-01T09:00:00Z');
const context = testContext({ queue: 'extract', name: 'extract-pending' });
const SCAN = '0190c5a4-0000-7000-8000-0000000000a1';
const MIRRORED = '0190c5a4-0000-7000-8000-0000000000a2';
const GONE = '0190c5a4-0000-7000-8000-0000000000a3';

function scan(id: string, overrides: Partial<LinkedFile> = {}): LinkedFile {
  return {
    id,
    kind: 'tor',
    status: 'no_text',
    textChars: 0,
    format: 'pdf',
    hasTextLayer: false,
    pageCount: 5,
    stored: true,
    mirrored: false,
    lastError: 'no usable text layer',
    lastAttemptAt: null,
    nextAttemptAt: null,
    ...overrides,
  };
}

/** The notices the store answers with, and the marks the sweep left. */
class MemoryPublicScans extends PublicScanStore {
  readonly scopes: DocumentReadScope[] = [];
  readonly marked: { documentId: string; pages: number }[] = [];

  constructor(
    private readonly notices: ScopeNotice[],
    private readonly taken: ReadonlySet<string> = new Set(),
  ) {
    super();
  }

  scopeNotices(_now: Date, scope: DocumentReadScope): Promise<ScopeNotice[]> {
    this.scopes.push(scope);
    return Promise.resolve(this.notices);
  }

  markQueued(documentId: string, pages: number): Promise<boolean> {
    if (this.taken.has(documentId)) {
      return Promise.resolve(false);
    }
    this.marked.push({ documentId, pages });
    return Promise.resolve(true);
  }
}

function setup(store: MemoryPublicScans, group = 'cis_plus') {
  const jobs = new RecordingJobProducer();
  const sweep = new PublicScanSweep(
    store,
    jobs,
    new FixedClock(NOW),
    testSettings({ extraction: true, focusCountryGroup: group }),
  );
  return { sweep, jobs };
}

describe('PublicScanSweep', () => {
  it('marks and queues the scans of the scope, and asks for a mirrored file first', async () => {
    const store = new MemoryPublicScans(
      [
        {
          noticeId: 'EBRD-1',
          deadlineAt: new Date('2026-12-29T00:00:00Z'),
          files: [scan(SCAN), scan(MIRRORED, { stored: false, mirrored: true }), scan(GONE)],
        },
      ],
      new Set([GONE]),
    );
    const { sweep, jobs } = setup(store);
    await expect(sweep.queue(context)).resolves.toEqual({ transcriptions: 1, copies: 1 });
    expect(store.scopes[0]).toMatchObject({ requestedOnly: false });
    expect(store.marked).toEqual([{ documentId: SCAN, pages: 5 }]);
    // A public scan is transcribed for no organization; a row taken meanwhile is left alone.
    expect(jobs.named('transcribe-document')[0]?.inputs).toEqual([{ documentId: SCAN }]);
    expect(jobs.named('mirror-document-bytes')[0]?.inputs).toEqual([
      { documentId: MIRRORED, reason: 'read' },
    ]);
  });

  it('queues nothing for a scan already on its way, and nothing outside a known group', async () => {
    const queued = scan(SCAN, {
      lastError: `${TRANSCRIPTION_QUEUED_PREFIX}a scan of 5 pages`,
      lastAttemptAt: NOW,
    });
    const busy = setup(
      new MemoryPublicScans([{ noticeId: 'EBRD-1', deadlineAt: null, files: [queued] }]),
    );
    await expect(busy.sweep.queue(context)).resolves.toEqual({ transcriptions: 0, copies: 0 });
    expect(busy.jobs.calls).toEqual([]);
    const unknown = new MemoryPublicScans([
      { noticeId: 'EBRD-1', deadlineAt: null, files: [scan(SCAN)] },
    ]);
    const nowhere = setup(unknown, 'atlantis');
    await expect(nowhere.sweep.queue(context)).resolves.toEqual({ transcriptions: 0, copies: 0 });
    expect(unknown.scopes).toEqual([]);
  });
});
