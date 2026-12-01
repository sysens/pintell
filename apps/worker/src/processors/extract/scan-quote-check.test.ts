import { Readable } from 'node:stream';

import type { ScanTranscriber } from '@pintell/ai/transcription';
import type { ObjectStream } from '@pintell/documents/storage';
import { describe, expect, it } from 'vitest';

import { blankPdf } from '../../testing/blank-pdf.js';
import { FixedClock } from '../../testing/fakes.js';
import { MemoryQuota } from './__fixtures__/memory-quota.js';
import {
  MemoryScans,
  SCAN_CALL,
  SCAN_DOCUMENT,
  SCAN_ORG,
  scanTranscription,
  ScriptedTranscriber,
  storedScan,
} from './__fixtures__/scans.js';
import { type CallShape, transcriptionCall, transcriptionTokens } from './call-estimate.js';
import { ScanQuoteCheck } from './scan-quote-check.js';
import type { SpendGate } from './spend-cap.js';
import type { TranscribedScan } from './scan-store.js';

const PAGE_1 = 'Terms of Reference for the supervision of works.';
const PAGE_3 = 'Team Leader | at least 15 years of experience | 12 months';
const TEXT = `${PAGE_1}\n\n${PAGE_3}`;
const QUOTES = ['Team Leader | at least 15 years of experience', 'Terms of Reference'];
const target = { documentId: SCAN_DOCUMENT, organizationId: SCAN_ORG };
const signal = new AbortController().signal;

/** A three-page scan whose second page is a drawing: its text holds pages 1 and 3. */
function transcribed(overrides: Partial<TranscribedScan> = {}): TranscribedScan {
  return {
    storageKey: `uploads/${SCAN_ORG}/${SCAN_DOCUMENT}`,
    text: TEXT,
    transcription: {
      model: 'claude-opus-5',
      promptVersion: 'transcribe-v2',
      pages: 3,
      missingPages: [],
      illegibleMarks: 0,
      inputTokens: 5000,
      outputTokens: 900,
      costUsd: 0.05,
      pageSpans: [
        { page: 1, start: 0, end: PAGE_1.length },
        { page: 3, start: PAGE_1.length + 2, end: TEXT.length },
      ],
    },
    ...overrides,
  };
}

function setup(options: {
  readonly text?: TranscribedScan | null;
  readonly transcriber?: Pick<ScanTranscriber, 'transcribe'> | null;
  readonly budget?: number;
}) {
  const scans = new MemoryScans(storedScan({ status: 'fetched', lastError: null }));
  scans.text = options.text === undefined ? transcribed() : options.text;
  const quota = new MemoryQuota(options.budget ?? 1_000_000);
  const pdf = blankPdf(3);
  const objects = {
    getObjectStream: (): Promise<ObjectStream | null> =>
      Promise.resolve({
        body: Readable.from([Buffer.from(pdf)]),
        size: pdf.byteLength,
        contentType: 'application/pdf',
      }),
  };
  const transcriber =
    options.transcriber === undefined
      ? new ScriptedTranscriber(scanTranscription())
      : options.transcriber;
  const check = new ScanQuoteCheck(
    scans,
    objects,
    transcriber,
    quota,
    new FixedClock(new Date('2026-11-20T10:00:00Z')),
  );
  return { check, quota, transcriber };
}

/** A second reading of pages 1 and 3. */
function secondReading(page1: string, page3: string) {
  return new ScriptedTranscriber(
    scanTranscription({
      pages: [
        { page: 1, text: page1, illegibleMarks: 0 },
        { page: 3, text: page3, illegibleMarks: 0 },
      ],
      calls: [SCAN_CALL, SCAN_CALL],
    }),
  );
}

describe('ScanQuoteCheck', () => {
  it('reads the pages of the quotes again, each alone, and confirms what both readings hold', async () => {
    const transcriber = secondReading(PAGE_1, PAGE_3);
    const { check, quota } = setup({ transcriber });
    const result = await check.check(target, QUOTES, signal);
    expect(result).toMatchObject({ checks: ['confirmed', 'confirmed'], pagesRead: 2 });
    // The pages that hold a quote, never the drawing between them, one page a request.
    expect(transcriber.batches[0]?.map((batch) => [batch.firstPage, batch.pageCount])).toEqual([
      [1, 1],
      [3, 1],
    ]);
    // Charged like the transcription: the worst case held, the real usage booked.
    expect(quota.settled).toEqual([{ reserved: transcriptionTokens([1, 1]), spent: 2 * 5800 }]);
    expect(result).toMatchObject({ inputTokens: 6600, outputTokens: 5000, costUsd: 0.16 });
  });

  it('says a quote differs when the second reading gives its page other words', async () => {
    const transcriber = secondReading(PAGE_1, PAGE_3.replace('15 years', '16 years'));
    const { check } = setup({ transcriber });
    await expect(check.check(target, QUOTES, signal)).resolves.toMatchObject({
      checks: ['differs', 'confirmed'],
    });
  });

  it('reads both pages of a quote that runs over a page break and holds it against the two', async () => {
    // The drawing on page 2 has no text: pages 1 and 3 follow each other in it.
    const quote = 'the supervision of works. Team Leader | at least 15 years';
    const transcriber = secondReading(PAGE_1, PAGE_3);
    const { check } = setup({ transcriber });
    await expect(check.check(target, [quote], signal)).resolves.toMatchObject({
      checks: ['confirmed'],
      pagesRead: 2,
    });
    expect(transcriber.batches[0]?.map((batch) => [batch.firstPage, batch.pageCount])).toEqual([
      [1, 1],
      [3, 1],
    ]);
    const misread = secondReading(PAGE_1.replace('works', 'roads'), PAGE_3);
    await expect(
      setup({ transcriber: misread }).check.check(target, [quote], signal),
    ).resolves.toMatchObject({ checks: ['differs'] });
  });

  it('answers nothing for a document whose text is not a transcription', async () => {
    const transcriber = new ScriptedTranscriber(scanTranscription());
    const { check, quota } = setup({ text: null, transcriber });
    await expect(check.check(target, QUOTES, signal)).resolves.toBeNull();
    expect(transcriber.batches).toEqual([]);
    expect(quota.settled).toEqual([]);
  });

  it('leaves the quotes unchecked, unpaid, when the budget cannot hold a second reading', async () => {
    const transcriber = new ScriptedTranscriber(scanTranscription());
    const { check } = setup({ budget: 100, transcriber });
    await expect(check.check(target, QUOTES, signal)).resolves.toMatchObject({
      checks: ['unchecked', 'unchecked'],
      pagesRead: 0,
      costUsd: 0,
    });
    expect(transcriber.batches).toEqual([]);
  });

  it('leaves the quotes unchecked without a model, or without page spans in the record', async () => {
    const keyless = setup({ transcriber: null });
    await expect(keyless.check.check(target, QUOTES, signal)).resolves.toMatchObject({
      checks: ['unchecked', 'unchecked'],
    });
    // A record made before spans were kept.
    const older = { ...transcribed().transcription };
    delete older.pageSpans;
    const spanless = setup({ text: transcribed({ transcription: older }) });
    await expect(spanless.check.check(target, QUOTES, signal)).resolves.toMatchObject({
      checks: ['unchecked', 'unchecked'],
    });
  });

  it('gives back the whole reservation when no request was answered', async () => {
    const unanswered = new ScriptedTranscriber(
      scanTranscription({
        pages: [],
        missingPages: [1, 3],
        calls: [],
        failure: { reason: 'overloaded', message: 'The API is overloaded.' },
      }),
    );
    const { check, quota } = setup({ transcriber: unanswered });
    await expect(check.check(target, QUOTES, signal)).resolves.toMatchObject({
      checks: ['unchecked', 'unchecked'],
    });
    expect(quota.released).toEqual([transcriptionTokens([1, 1])]);
  });

  it("reads a public scan's pages on the pass's hold, logged as public, never from a quota", async () => {
    const covered: (readonly CallShape[])[] = [];
    const gate = (cap: 'daily' | null): SpendGate => ({
      cover: (calls) => {
        covered.push(calls);
        return Promise.resolve(cap);
      },
    });
    const transcriber = secondReading(PAGE_1, PAGE_3);
    const { check, quota } = setup({ transcriber });
    const open = { documentId: SCAN_DOCUMENT, spend: gate(null) };
    await expect(check.check(open, QUOTES, signal)).resolves.toMatchObject({
      checks: ['confirmed', 'confirmed'],
      costUsd: 0.16,
    });
    expect(covered).toEqual([[transcriptionCall(1), transcriptionCall(1)]]);
    expect(transcriber.features).toEqual(['public_transcription']);
    expect(quota.settled).toEqual([]);
    // Past a ceiling the quotes stay unchecked, and nothing is read.
    const capped = secondReading(PAGE_1, PAGE_3);
    const past = setup({ transcriber: capped });
    await expect(
      past.check.check({ documentId: SCAN_DOCUMENT, spend: gate('daily') }, QUOTES, signal),
    ).resolves.toMatchObject({ checks: ['unchecked', 'unchecked'], costUsd: 0 });
    expect(capped.batches).toEqual([]);
  });
});
