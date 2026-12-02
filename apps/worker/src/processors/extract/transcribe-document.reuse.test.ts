import { TRANSCRIPTION_PROMPT_VERSION } from '@pintell/ai/transcription';
import { describe, expect, it } from 'vitest';

import { FixedClock, RecordingJobProducer, testContext } from '../../testing/fakes.js';
import { MemoryExtractionStore } from './__fixtures__/memory-extraction-store.js';
import { MemoryQuota } from './__fixtures__/memory-quota.js';
import {
  FailedSearches,
  MemoryScans,
  SCAN_DOCUMENT as DOCUMENT,
  SCAN_ORG as ORG,
  scanTranscription,
  ScriptedTranscriber,
  storedScan,
} from './__fixtures__/scans.js';
import type { EarlierTranscription } from './scan-store.js';
import { TranscribeDocumentHandler } from './transcribe-document.handler.js';

// The same scan uploaded a second time by the same organization: the earlier
// transcription is copied over instead of paid for again.
const context = testContext({ queue: 'extract', name: 'transcribe-document' });
const SEARCH = '0190c5a4-0000-7000-8000-0000000000e2';
const forSearch = { documentId: DOCUMENT, organizationId: ORG, expertSearchId: SEARCH };
const EARLIER: EarlierTranscription = {
  documentId: '0190c5a4-0000-7000-8000-0000000000d0',
  text: {
    text: 'Terms of Reference\n\nTeam Leader: 15 years',
    truncated: false,
    note: null,
    transcription: {
      model: 'claude-opus-5',
      promptVersion: TRANSCRIPTION_PROMPT_VERSION,
      pages: 2,
      missingPages: [],
      illegibleMarks: 0,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
      pageSpans: [
        { page: 1, start: 0, end: 18 },
        { page: 2, start: 20, end: 41 },
      ],
    },
  },
};

function setup(earlier: EarlierTranscription | null) {
  const scans = new MemoryScans(storedScan());
  scans.earlier = earlier;
  const jobs = new RecordingJobProducer();
  // A budget that is spent: a transcription would be refused.
  const quota = new MemoryQuota(10);
  const transcriber = new ScriptedTranscriber(scanTranscription());
  // The stored file is never fetched when the text is copied.
  const objects = { getObjectStream: () => Promise.resolve(null) };
  const publicScans = { transcribe: () => Promise.resolve({ status: 'public' }) };
  const handler = new TranscribeDocumentHandler(
    scans,
    new FailedSearches(),
    new MemoryExtractionStore(),
    objects,
    jobs,
    new FixedClock(new Date('2026-12-02T15:00:00Z')),
    transcriber,
    quota,
    publicScans,
  );
  return { handler, scans, jobs, quota, transcriber };
}

describe('TranscribeDocumentHandler, for a scan the organization uploaded before', () => {
  it('copies the earlier transcription: no request, no charge, even on a spent budget', async () => {
    const { handler, scans, jobs, quota, transcriber } = setup(EARLIER);
    await expect(handler.handle(forSearch, context)).resolves.toEqual({
      status: 'reused',
      from: EARLIER.documentId,
      chars: EARLIER.text.text.length,
      followUps: ['read-expert-search'],
    });
    expect(scans.saved).toEqual(EARLIER.text);
    expect(scans.failed).toBeNull();
    expect(transcriber.batches).toEqual([]);
    expect(quota.settled).toEqual([]);
    // Handed on as a transcribed scan is.
    expect(jobs.named('read-expert-search')[0]?.inputs).toEqual([
      { searchId: SEARCH, documentId: DOCUMENT, organizationId: ORG },
    ]);
  });

  it('goes on to the stored file when there is no earlier transcription', async () => {
    const { handler, scans, transcriber } = setup(null);
    await expect(handler.handle(forSearch, context)).resolves.toMatchObject({
      status: 'failed',
      code: 'upload_incomplete',
    });
    // The file was asked for: the transcription was on its way (the file is simply gone here).
    expect(scans.failed).toContain('upload_incomplete');
    expect(transcriber.batches).toEqual([]);
  });
});
