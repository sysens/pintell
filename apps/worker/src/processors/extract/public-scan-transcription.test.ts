import { Readable } from 'node:stream';

import type { ScanTranscriber } from '@pintell/ai/transcription';
import type { ObjectStream } from '@pintell/documents/storage';
import { UnrecoverableError } from 'bullmq';
import { describe, expect, it } from 'vitest';

import { blankPdf } from '../../testing/blank-pdf.js';
import {
  FixedClock,
  RecordingJobProducer,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import { NEW_DOCUMENT_SETTLE_MS } from '../harvest/public-document-follow-ups.js';
import type { DocumentReadScope } from '../shared/focus.js';
import { MemorySpendLedger } from './__fixtures__/memory-spend-ledger.js';
import {
  MemoryScans,
  SCAN_CALL,
  SCAN_DOCUMENT as DOCUMENT,
  scanTranscription as transcription,
  ScriptedTranscriber,
  storedScan,
} from './__fixtures__/scans.js';
import { PUBLIC_SCAN_RETRY_MS } from './public-scan-rules.js';
import { PublicScanTranscription } from './public-scan-transcription.js';
import type { StoredScan } from './scan-store.js';
import { SpendGuard } from './spend-cap.js';

const NOW = new Date('2026-12-01T09:00:00Z');
const RETRY_AT = new Date(NOW.getTime() + PUBLIC_SCAN_RETRY_MS);
const context = testContext({ queue: 'extract', name: 'transcribe-document' });

/** A captured Terms of Reference without a text layer, queued by the sweep. */
function publicScan(overrides: Partial<StoredScan> = {}): StoredScan {
  return storedScan({
    origin: 'captured',
    ownerOrganizationId: null,
    uploadedByUserId: null,
    storageKey: 'documents/ab/abcdef.pdf',
    ...overrides,
  });
}

function setup(
  options: {
    readonly scan?: StoredScan;
    readonly transcriber?: Pick<ScanTranscriber, 'transcribe'> | null;
    readonly linking?: readonly string[];
    readonly settledUsd?: number;
    /** Notices that still wait on another of their scans. */
    readonly awaiting?: readonly string[];
    readonly pages?: number;
    readonly dailyUsd?: number;
  } = {},
) {
  const scans = new MemoryScans(options.scan ?? publicScan());
  const scopes: DocumentReadScope[] = [];
  const documents = {
    openNoticesLinking: (_id: string, _now: Date, scope: DocumentReadScope) => {
      scopes.push(scope);
      return Promise.resolve([...(options.linking ?? ['OP-1', 'OP-2'])]);
    },
  };
  const pdf = blankPdf(options.pages ?? 2);
  const objects = {
    getObjectStream: (): Promise<ObjectStream | null> =>
      Promise.resolve({
        body: Readable.from([Buffer.from(pdf)]),
        size: pdf.byteLength,
        contentType: 'application/pdf',
      }),
  };
  const ledger = new MemorySpendLedger();
  ledger.settled = { todayUsd: options.settledUsd ?? 0, monthUsd: options.settledUsd ?? 0 };
  const clock = new FixedClock(NOW);
  const caps = { dailyUsd: options.dailyUsd ?? 5, monthlyUsd: 50 };
  const spend = new SpendGuard(ledger, caps, 'claude-opus-5', clock);
  const transcriber =
    options.transcriber === undefined
      ? new ScriptedTranscriber(transcription())
      : options.transcriber;
  const jobs = new RecordingJobProducer();
  const queued = {
    noticesAwaitingScans: () => Promise.resolve(new Set(options.awaiting ?? [])),
  };
  const service = new PublicScanTranscription(
    scans,
    documents,
    objects,
    transcriber,
    spend,
    clock,
    queued,
    jobs,
    testSettings({ extraction: true, indexing: true }),
    // A configured model: the notices are read again at every layer.
    { send: () => Promise.reject(new Error('the transcriber is scripted')) },
  );
  return { service, scans, ledger, jobs, scopes, transcriber };
}

describe('PublicScanTranscription', () => {
  it('holds the worst case on the public books, logs the calls as public and hands the text on', async () => {
    const { service, scans, ledger, jobs, scopes, transcriber } = setup();
    const result = await service.transcribe(publicScan(), context);
    expect(result).toMatchObject({ status: 'transcribed', pages: 2, pagesRead: 2, public: true });
    // The whole document was held before the first request, and dropped after the last:
    // its calls are in `ai_calls`, which the ceilings read.
    expect(ledger.asked).toHaveLength(1);
    expect(ledger.asked[0]).toBeGreaterThan(0);
    expect(ledger.holds.size).toBe(0);
    expect((transcriber as ScriptedTranscriber).features).toEqual(['public_transcription']);
    expect(scans.saved?.transcription).toMatchObject({ pages: 2, costUsd: SCAN_CALL.costUsd });
    // Checked before paying, then read again for the open notices of the scope that link
    // it, as a fetched document is.
    const members = expect.arrayContaining(['Uzbekistan']) as string[];
    const scope = { members, requested: true };
    expect(scopes).toEqual([scope, scope]);
    expect(jobs.named('index-document')[0]?.inputs).toEqual([{ documentId: DOCUMENT }]);
    expect(jobs.named('extract-notice')[0]?.inputs).toEqual([
      { noticeId: 'OP-1', layers: ['L1', 'L2', 'L3'], reason: 'new_document' },
      { noticeId: 'OP-2', layers: ['L1', 'L2', 'L3'], reason: 'new_document' },
    ]);
    // Read a few minutes later, with whatever else arrives meanwhile.
    expect(jobs.named('extract-notice')[0]?.options).toMatchObject({
      delayMs: NEW_DOCUMENT_SETTLE_MS,
    });
  });

  it('reads a scan longer than a transcription reads as far as its text could go', async () => {
    const transcriber = new ScriptedTranscriber(transcription());
    // 150 pages hold about $13 at Opus 5's price: more than the default test ceiling.
    const { service, scans } = setup({ pages: 152, transcriber, dailyUsd: 40 });
    await expect(
      service.transcribe(publicScan({ pageCount: 152 }), context),
    ).resolves.toMatchObject({ status: 'transcribed', pages: 152 });
    const batches = transcriber.batches[0] ?? [];
    expect(batches).toHaveLength(15);
    expect(batches.at(-1)).toMatchObject({ firstPage: 141, pageCount: 10 });
    // The pages past the limit are named as not read, never filled in.
    expect(scans.saved?.transcription.missingPages).toEqual(expect.arrayContaining([151, 152]));
    expect(scans.saved?.note).toContain('of 152 not read');
  });

  it('leaves a notice that waits on another of its scans to that scan', async () => {
    const { service, jobs } = setup({ awaiting: ['OP-2'] });
    await expect(service.transcribe(publicScan(), context)).resolves.toMatchObject({
      status: 'transcribed',
    });
    expect(jobs.named('index-document')[0]?.inputs).toEqual([{ documentId: DOCUMENT }]);
    // Read again once, by whichever scan of OP-2 finishes last.
    expect(jobs.named('extract-notice')[0]?.inputs).toEqual([
      { noticeId: 'OP-1', layers: ['L1', 'L2', 'L3'], reason: 'new_document' },
    ]);
  });

  it('hands the notices on when the last scan they waited on fails, without indexing it', async () => {
    const failure = { reason: 'invalid_output' as const, message: 'no page markers' };
    const empty = transcription({ pages: [], missingPages: [1, 2], failure });
    const { service, jobs } = setup({ transcriber: new ScriptedTranscriber(empty) });
    await expect(service.transcribe(publicScan(), context)).resolves.toMatchObject({
      status: 'failed',
    });
    expect(jobs.named('index-document')).toEqual([]);
    expect(jobs.named('extract-notice')[0]?.inputs).toHaveLength(2);
  });

  it('pays nothing for a scan no open notice of the scope links any more, and looks again later', async () => {
    const { service, scans, ledger, transcriber } = setup({ linking: [] });
    await expect(service.transcribe(publicScan(), context)).resolves.toMatchObject({
      status: 'failed',
      code: 'out_of_scope',
    });
    expect(scans.failed).toBe('out_of_scope: transcription: no open notice in the reading scope');
    expect(scans.retryAt).toEqual(RETRY_AT);
    expect(ledger.asked).toEqual([]);
    expect((transcriber as ScriptedTranscriber).batches).toEqual([]);
  });

  it('waits for the ceiling instead of reading a scan in part', async () => {
    const { service, scans, ledger, transcriber } = setup({ settledUsd: 4.99 });
    await expect(service.transcribe(publicScan(), context)).resolves.toMatchObject({
      status: 'failed',
      code: 'spend_cap',
    });
    expect(scans.failed).toBe('spend_cap: transcription: the daily spend ceiling is reached');
    expect(scans.retryAt).toEqual(RETRY_AT);
    expect(ledger.holds.size).toBe(0);
    expect((transcriber as ScriptedTranscriber).batches).toEqual([]);
  });

  it('does not ask again on its own for a scan whose transcription was billed and gave nothing', async () => {
    const failure = { reason: 'invalid_output' as const, message: 'no page markers' };
    const empty = transcription({ pages: [], missingPages: [1, 2], failure });
    const { service, scans, ledger } = setup({ transcriber: new ScriptedTranscriber(empty) });
    await expect(service.transcribe(publicScan(), context)).resolves.toMatchObject({
      status: 'failed',
      code: 'service_unavailable',
      retryAt: null,
    });
    expect(scans.failed).toBe(
      'service_unavailable: transcription: invalid_output: no page markers',
    );
    expect(ledger.holds.size).toBe(0);
  });

  it('asks the queue again when nothing was billed, and the sweep after the last attempt', async () => {
    const failure = { reason: 'overloaded' as const, message: 'The API is overloaded.' };
    const unanswered = transcription({ pages: [], missingPages: [1, 2], calls: [], failure });
    const first = setup({ transcriber: new ScriptedTranscriber(unanswered) });
    await expect(first.service.transcribe(publicScan(), context)).rejects.toThrow(/overloaded/);
    expect(first.ledger.holds.size).toBe(0);
    const last = setup({ transcriber: new ScriptedTranscriber(unanswered) });
    await expect(
      last.service.transcribe(publicScan(), { ...context, attempt: 2 }),
    ).resolves.toMatchObject({ status: 'failed', retryAt: RETRY_AT.toISOString() });
  });

  it("never treats an organization's upload as public", async () => {
    const { service } = setup();
    await expect(service.transcribe(storedScan(), context)).rejects.toBeInstanceOf(
      UnrecoverableError,
    );
  });

  it('hands on a scan an earlier run transcribed, and leaves alone one nobody queued', async () => {
    const done = setup({ scan: publicScan({ status: 'fetched' }) });
    done.scans.text = {
      storageKey: 'documents/ab/abcdef.pdf',
      text: 'Terms of Reference',
      transcription: {
        model: 'claude-opus-5',
        promptVersion: 'transcribe-v3',
        pages: 2,
        missingPages: [],
        illegibleMarks: 0,
        inputTokens: 3300,
        outputTokens: 2500,
        costUsd: 0.08,
      },
    };
    await expect(
      done.service.transcribe(publicScan({ status: 'fetched' }), context),
    ).resolves.toMatchObject({ skipped: 'already_transcribed' });
    expect(done.jobs.named('extract-notice')).toHaveLength(1);
    expect(done.ledger.asked).toEqual([]);
    const plain = setup();
    await expect(
      plain.service.transcribe(publicScan({ lastError: 'no usable text layer' }), context),
    ).resolves.toEqual({ skipped: 'not_queued', status: 'no_text' });
  });
});
