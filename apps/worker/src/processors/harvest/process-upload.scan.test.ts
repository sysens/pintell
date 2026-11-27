import { Readable } from 'node:stream';

import type { ClaudeClient } from '@pintell/ai';
import { type JsonObject, TRANSCRIPTION_QUEUED_PREFIX } from '@pintell/contracts';
import type { ObjectStream, UploadVerification } from '@pintell/documents/storage';
import { noopAnalytics } from '@pintell/server-kit';
import { describe, expect, it } from 'vitest';

import { blankPdf } from '../../testing/blank-pdf.js';
import {
  FixedClock,
  RecordingJobProducer,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import type { ExtractedContent } from './document-outcome.js';
import { DocumentStore, type StoredDocument } from './document-store.js';
import { ProcessUploadHandler } from './process-upload.handler.js';

const ORG = 'org_acme';
const DOCUMENT = '0b0f3c3e-1f5a-4d6a-9d2e-2b8f6c1a9e10';
const SEARCH = '0b0f3c3e-1f5a-4d6a-9d2e-2b8f6c1a9e11';
const context = testContext({ queue: 'harvest', name: 'process-upload' });

class MemoryDocuments extends DocumentStore {
  readonly saved: ExtractedContent[] = [];
  readonly notified: { type: string; payload: JsonObject }[] = [];

  constructor(private readonly document: StoredDocument) {
    super();
  }

  load(): Promise<StoredDocument | null> {
    return Promise.resolve(this.document);
  }

  recordFailure(): Promise<void> {
    return Promise.resolve();
  }

  saveContent(_id: string, _bytes: object, content: ExtractedContent): Promise<void> {
    this.saved.push(content);
    return Promise.resolve();
  }

  markRejected(): Promise<void> {
    return Promise.resolve();
  }

  openNoticesLinking(): Promise<string[]> {
    return Promise.resolve([]);
  }

  notify(
    _userId: string,
    _organizationId: string,
    type: string,
    payload: JsonObject,
  ): Promise<void> {
    this.notified.push({ type, payload });
    return Promise.resolve();
  }

  linkedNotice(): Promise<string | null> {
    return Promise.resolve(null);
  }
}

/** A model that must not be called: a scan is transcribed by a later job, never here. */
const UNCALLED_MODEL: ClaudeClient = {
  send: () => Promise.reject(new Error('process-upload called the model')),
};

/** A scanned PDF of `pages` pages landed as an organization's upload. */
function setup(pages: number, claude: ClaudeClient | null) {
  const bytes = Buffer.from(blankPdf(pages));
  const document: StoredDocument = {
    id: DOCUMENT,
    origin: 'uploaded',
    url: null,
    status: 'pending',
    attempts: 0,
    ownerOrganizationId: ORG,
    sourceKey: null,
    uploadedByUserId: 'user_1',
    contentType: 'application/pdf',
    sizeBytes: bytes.byteLength,
    filename: 'tor-scan.pdf',
  };
  const store = new MemoryDocuments(document);
  const head = {
    size: bytes.byteLength,
    contentType: 'application/pdf',
    etag: null,
    lastModified: null,
  };
  const objects = {
    verifyUpload: (): Promise<UploadVerification> => Promise.resolve({ ok: true, head }),
    getObjectStream: (): Promise<ObjectStream | null> =>
      Promise.resolve({
        body: Readable.from([bytes]),
        size: bytes.byteLength,
        contentType: 'application/pdf',
      }),
    deleteObject: (): Promise<void> => Promise.resolve(),
  };
  const jobs = new RecordingJobProducer();
  const handler = new ProcessUploadHandler(
    store,
    objects,
    jobs,
    new FixedClock(new Date('2026-11-20T08:00:00Z')),
    noopAnalytics,
    testSettings(),
    claude,
  );
  return { handler, store, jobs };
}

describe('ProcessUploadHandler with a scanned PDF', () => {
  it('queues the scan of an expert search for transcription instead of refusing it', async () => {
    const { handler, store, jobs } = setup(3, UNCALLED_MODEL);
    const payload = { documentId: DOCUMENT, organizationId: ORG, expertSearchId: SEARCH };
    const result = await handler.handle(payload, context);
    expect(result).toMatchObject({ status: 'no_text', followUps: ['transcribe-document'] });
    // Stored as the scan it is, with the note that says it is being read.
    expect(store.saved[0]).toMatchObject({
      status: 'no_text',
      format: 'pdf',
      pageCount: 3,
      hasTextLayer: false,
      problem: `${TRANSCRIPTION_QUEUED_PREFIX}a scan of 3 pages`,
    });
    expect(jobs.named('transcribe-document')[0]?.inputs).toEqual([payload]);
    // Nothing reads it before it has a text, and nobody is told it failed.
    expect(jobs.named('read-expert-search')).toEqual([]);
    expect(store.notified).toEqual([]);
  });

  it('queues the scan of a notice upload with its notice, and indexes nothing yet', async () => {
    const { handler, jobs } = setup(2, UNCALLED_MODEL);
    const payload = { documentId: DOCUMENT, organizationId: ORG, noticeId: 'OP00000001' };
    await expect(handler.handle(payload, context)).resolves.toMatchObject({
      followUps: ['transcribe-document'],
    });
    expect(jobs.named('transcribe-document')[0]?.inputs).toEqual([payload]);
    expect(jobs.named('extract-upload')).toEqual([]);
    expect(jobs.named('index-document')).toEqual([]);
  });

  it('refuses a scan as before when no model is configured', async () => {
    const { handler, store, jobs } = setup(2, null);
    const payload = { documentId: DOCUMENT, organizationId: ORG, noticeId: 'OP00000001' };
    await expect(handler.handle(payload, context)).resolves.toMatchObject({
      status: 'no_text',
      followUps: [],
    });
    expect(store.saved[0]?.problem).toBe('no usable text layer');
    expect(jobs.calls).toEqual([]);
    expect(store.notified[0]).toMatchObject({
      type: 'document_failed',
      payload: { code: 'unsupported_document' },
    });
  });

  it('leaves a scan longer than a transcription reads unread', async () => {
    const { handler, store, jobs } = setup(151, UNCALLED_MODEL);
    const payload = { documentId: DOCUMENT, organizationId: ORG, expertSearchId: SEARCH };
    await expect(handler.handle(payload, context)).resolves.toMatchObject({
      status: 'no_text',
      followUps: [],
    });
    expect(store.saved[0]?.problem).toBe('no usable text layer');
    expect(jobs.calls).toEqual([]);
  });
});
