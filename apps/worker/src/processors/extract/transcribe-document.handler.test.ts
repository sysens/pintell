import { Readable } from 'node:stream';

import type { AiFailure, ClaudeMessage } from '@pintell/ai';
import {
  pageMarker,
  ScanTranscriber,
  TRANSCRIPTION_PROMPT_VERSION,
} from '@pintell/ai/transcription';
import type { ObjectStream } from '@pintell/documents/storage';
import { UnrecoverableError } from 'bullmq';
import { describe, expect, it } from 'vitest';

import { blankPdf } from '../../testing/blank-pdf.js';
import { FixedClock, RecordingJobProducer, testContext } from '../../testing/fakes.js';
import { answer, ScriptedClaude } from './__fixtures__/claude.js';
import { MemoryExtractionStore } from './__fixtures__/memory-extraction-store.js';
import { MemoryQuota } from './__fixtures__/memory-quota.js';
import {
  FailedSearches,
  MemoryScans,
  SCAN_DOCUMENT as DOCUMENT,
  SCAN_ORG as ORG,
  scanTranscription as transcription,
  ScriptedTranscriber,
  storedScan as scan,
} from './__fixtures__/scans.js';
import { transcriptionTokens } from './call-estimate.js';
import type { StoredScan } from './scan-store.js';
import { missingPageLine } from './scan-text.js';
import { TranscribeDocumentHandler } from './transcribe-document.handler.js';

const SEARCH = '0190c5a4-0000-7000-8000-0000000000e1';
const context = testContext({ queue: 'extract', name: 'transcribe-document' });
const forSearch = { documentId: DOCUMENT, organizationId: ORG, expertSearchId: SEARCH };
const forNotice = { documentId: DOCUMENT, organizationId: ORG, noticeId: 'OP00000001' };

const OVERLOADED: AiFailure = { reason: 'overloaded', message: 'The API is overloaded.' };

function setup(options: {
  readonly scan?: StoredScan | null;
  readonly transcriber?: Pick<ScanTranscriber, 'transcribe'> | null;
  readonly budget?: number;
  readonly pages?: number;
}) {
  const scans = new MemoryScans(options.scan === undefined ? scan() : options.scan);
  const searches = new FailedSearches();
  const store = new MemoryExtractionStore();
  const jobs = new RecordingJobProducer();
  const quota = new MemoryQuota(options.budget ?? 1_000_000);
  const pdf = blankPdf(options.pages ?? 2);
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
      ? new ScriptedTranscriber(transcription())
      : options.transcriber;
  const publicScans = {
    scans: [] as StoredScan[],
    transcribe(public_: StoredScan) {
      this.scans.push(public_);
      return Promise.resolve({ status: 'public' });
    },
  };
  const handler = new TranscribeDocumentHandler(
    scans,
    searches,
    store,
    objects,
    jobs,
    new FixedClock(new Date('2026-11-20T09:00:00Z')),
    transcriber,
    quota,
    publicScans,
  );
  return { handler, scans, searches, store, jobs, quota, transcriber, publicScans };
}

/** A model reply holding the given pages under their markers. */
function pagesReply(...texts: string[]): ClaudeMessage {
  const text = texts.map((page, index) => `${pageMarker(index + 1)}\n${page}`).join('\n');
  return { ...answer(), content: [{ type: 'text', text, citations: null }] };
}

describe('TranscribeDocumentHandler', () => {
  it('stores the transcription as the text, charges the organization and hands the scan on', async () => {
    const { handler, scans, jobs, quota } = setup({});
    const result = await handler.handle(forSearch, context);
    expect(result).toMatchObject({
      status: 'transcribed',
      pages: 2,
      pagesRead: 2,
      missingPages: 0,
      inputTokens: 3300,
      outputTokens: 2500,
      followUps: ['read-expert-search'],
    });
    expect(scans.saved).toEqual({
      text: 'Terms of Reference\n\nTeam Leader: 15 years',
      truncated: false,
      note: null,
      // The record kept beside the text: what made it, what it cost, what it lacks.
      transcription: {
        model: 'claude-opus-5',
        promptVersion: TRANSCRIPTION_PROMPT_VERSION,
        pages: 2,
        missingPages: [],
        illegibleMarks: 0,
        inputTokens: 3300,
        outputTokens: 2500,
        costUsd: 0.08,
        // Where each page stands in the text: what traces a quote back to its page.
        pageSpans: [
          { page: 1, start: 0, end: 18 },
          { page: 2, start: 20, end: 41 },
        ],
      },
    });
    // The worst case was held, and what the calls used is what was booked.
    expect(quota.settled).toEqual([{ reserved: transcriptionTokens([2]), spent: 5800 }]);
    expect(jobs.named('read-expert-search')[0]?.inputs).toEqual([
      { searchId: SEARCH, documentId: DOCUMENT, organizationId: ORG },
    ]);
  });

  it('cuts a long scan into batches of pages, each read by its own request', async () => {
    // Not "page 1": a line with nothing but the page's own number is left out as its page number.
    const first = Array.from({ length: 10 }, (_, index) => `section ${String(index + 1)}`);
    const claude = new ScriptedClaude(pagesReply(...first), pagesReply('section 11', 'section 12'));
    const { handler, scans, quota } = setup({
      pages: 12,
      scan: scan({ pageCount: 12 }),
      transcriber: new ScanTranscriber(claude, {}, { concurrency: 1 }),
    });
    const result = await handler.handle(forNotice, context);
    expect(result).toMatchObject({
      pages: 12,
      pagesRead: 12,
      followUps: ['extract-upload', 'index-document'],
    });
    expect(claude.requests).toHaveLength(2);
    expect(scans.saved?.text.split('\n\n')).toEqual([...first, 'section 11', 'section 12']);
    expect(quota.settled[0]?.reserved).toBe(transcriptionTokens([10, 2]));
  });

  it('records a page no answer gave, in the text and on the document, and still hands on', async () => {
    const partial = transcription({
      pages: [{ page: 2, text: 'Team Leader: 15 years', illegibleMarks: 1 }],
      missingPages: [1],
      failure: { reason: 'invalid_output', message: 'The answer holds 1 of 2 pages.' },
    });
    const { handler, scans, jobs } = setup({ transcriber: new ScriptedTranscriber(partial) });
    const result = await handler.handle(forSearch, context);
    expect(result).toMatchObject({ status: 'transcribed', pagesRead: 1, missingPages: 1 });
    expect(scans.saved?.text).toBe(`${missingPageLine(1)}\n\nTeam Leader: 15 years`);
    expect(scans.saved?.note).toBe('transcription_gaps: pages 1 of 2 not read');
    expect(scans.saved?.transcription).toMatchObject({ missingPages: [1], illegibleMarks: 1 });
    expect(jobs.named('read-expert-search')).toHaveLength(1);
  });

  it('refuses a scan the monthly budget cannot hold, before any model call', async () => {
    const transcriber = new ScriptedTranscriber(transcription());
    const { handler, scans, searches, jobs } = setup({ budget: 1000, transcriber });
    await expect(handler.handle(forSearch, context)).resolves.toMatchObject({
      status: 'failed',
      code: 'quota_exhausted',
    });
    expect(transcriber.batches).toEqual([]);
    expect(searches.failed).toBe('quota_exhausted');
    expect(scans.failed).toMatch(/^quota_exhausted: transcription: /);
    expect(jobs.calls).toEqual([]);
  });

  it('asks the queue again when nothing was answered, and gives up on the last attempt', async () => {
    const unanswered = transcription({
      pages: [],
      missingPages: [1, 2],
      calls: [],
      failure: OVERLOADED,
    });
    const first = setup({ transcriber: new ScriptedTranscriber(unanswered) });
    await expect(first.handler.handle(forSearch, context)).rejects.toThrow(/overloaded/);
    // Nothing was billed: the whole reservation goes back, and nobody is told yet.
    expect(first.quota.released).toEqual([transcriptionTokens([2])]);
    expect(first.searches.failed).toBeNull();

    const last = setup({ transcriber: new ScriptedTranscriber(unanswered) });
    await expect(last.handler.handle(forSearch, { ...context, attempt: 2 })).resolves.toMatchObject(
      { status: 'failed', code: 'service_unavailable' },
    );
    expect(last.searches.failed).toBe('service_unavailable');
    expect(last.scans.saved).toBeNull();
  });

  it('settles what a refused transcription was billed, and tells the uploader of a notice', async () => {
    const refused = transcription({
      pages: [],
      missingPages: [1, 2],
      failure: { reason: 'refused', message: 'The model declined the request.' },
    });
    const { handler, store, quota, scans } = setup({
      transcriber: new ScriptedTranscriber(refused),
    });
    await expect(handler.handle(forNotice, context)).resolves.toMatchObject({
      status: 'failed',
      code: 'service_unavailable',
    });
    expect(quota.settled).toHaveLength(1);
    expect(scans.failed).toMatch(/refused/);
    expect(store.notifications[0]).toMatchObject({
      userIds: ['user_1'],
      type: 'document_failed',
      payload: { documentId: DOCUMENT, noticeId: 'OP00000001', code: 'service_unavailable' },
    });
  });

  it('hands on a scan an earlier run transcribed, without paying again', async () => {
    const transcriber = new ScriptedTranscriber(transcription());
    const { handler, jobs, quota } = setup({
      scan: scan({ status: 'fetched', lastError: null }),
      transcriber,
    });
    await expect(handler.handle(forSearch, context)).resolves.toEqual({
      skipped: 'already_transcribed',
      followUps: ['read-expert-search'],
    });
    expect(transcriber.batches).toEqual([]);
    expect(quota.settled).toEqual([]);
    expect(jobs.named('read-expert-search')).toHaveLength(1);
  });

  it('leaves alone a scan nobody queued, and fails without a model', async () => {
    const plain = setup({ scan: scan({ lastError: 'no usable text layer' }) });
    await expect(plain.handler.handle(forSearch, context)).resolves.toEqual({
      skipped: 'not_queued',
      status: 'no_text',
    });
    const keyless = setup({ transcriber: null });
    await expect(keyless.handler.handle(forSearch, context)).resolves.toMatchObject({
      status: 'failed',
      code: 'service_unavailable',
    });
    expect(keyless.searches.failed).toBe('service_unavailable');
  });

  it('never transcribes a document for an organization that does not own it', async () => {
    const { handler } = setup({ scan: scan({ ownerOrganizationId: 'org_other' }) });
    await expect(handler.handle(forSearch, context)).rejects.toBeInstanceOf(UnrecoverableError);
  });

  it('leaves a scan queued for no organization to the public transcription', async () => {
    const { handler, publicScans, quota } = setup({});
    await expect(handler.handle({ documentId: DOCUMENT }, context)).resolves.toEqual({
      status: 'public',
    });
    expect(publicScans.scans.map((found) => found.id)).toEqual([DOCUMENT]);
    expect(quota.settled).toEqual([]);
    expect(quota.released).toEqual([]);
  });
});
