import { Readable } from 'node:stream';

import type { JsonObject } from '@pintell/contracts';
import type { ObjectStream, UploadVerification } from '@pintell/documents/storage';
import { type AnalyticsEvent, noopAnalytics } from '@pintell/server-kit';
import { UnrecoverableError } from 'bullmq';
import { describe, expect, it } from 'vitest';

import type { FeatureFlags } from '../../config/env.js';
import {
  FixedClock,
  RecordingJobProducer,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import type { ExtractedContent } from './document-outcome.js';
import { DocumentStore, type StoredBytes, type StoredDocument } from './document-store.js';
import { declarationProblem, ProcessUploadHandler } from './process-upload.handler.js';

const ORG = 'org_acme';
const DOCUMENT = '0b0f3c3e-1f5a-4d6a-9d2e-2b8f6c1a9e10';
const TEXT = 'Our firm completed three similar road supervision contracts. '.repeat(8);

class MemoryDocuments extends DocumentStore {
  readonly rejected: string[] = [];
  readonly saved: { bytes: StoredBytes; content: ExtractedContent }[] = [];
  readonly notified: { userId: string; type: string; payload: JsonObject }[] = [];

  constructor(private readonly document: StoredDocument | null) {
    super();
  }

  load(): Promise<StoredDocument | null> {
    return Promise.resolve(this.document);
  }

  recordFailure(): Promise<void> {
    return Promise.resolve();
  }

  saveContent(_id: string, bytes: StoredBytes, content: ExtractedContent): Promise<void> {
    this.saved.push({ bytes, content });
    return Promise.resolve();
  }

  markRejected(_id: string, reason: string): Promise<void> {
    this.rejected.push(reason);
    return Promise.resolve();
  }

  openNoticesLinking(): Promise<string[]> {
    return Promise.resolve([]);
  }

  notify(
    userId: string,
    _organizationId: string,
    type: string,
    payload: JsonObject,
  ): Promise<void> {
    this.notified.push({ userId, type, payload });
    return Promise.resolve();
  }

  linkedNotice(): Promise<string | null> {
    return Promise.resolve('OP00000001');
  }
}

function upload(overrides: Partial<StoredDocument> = {}): StoredDocument {
  return {
    id: DOCUMENT,
    origin: 'uploaded',
    url: null,
    status: 'awaiting_upload',
    attempts: 0,
    ownerOrganizationId: ORG,
    sourceKey: null,
    uploadedByUserId: 'user_1',
    contentType: 'text/plain',
    sizeBytes: Buffer.byteLength(TEXT),
    filename: 'experience.txt',
    ...overrides,
  };
}

function setup(
  document: StoredDocument | null,
  verification: UploadVerification,
  features: Partial<FeatureFlags> = {},
) {
  const store = new MemoryDocuments(document);
  const deleted: string[] = [];
  const events: AnalyticsEvent[] = [];
  const objects = {
    verifyUpload: (): Promise<UploadVerification> => Promise.resolve(verification),
    getObjectStream: (): Promise<ObjectStream | null> =>
      Promise.resolve({
        body: Readable.from([Buffer.from(TEXT)]),
        size: Buffer.byteLength(TEXT),
        contentType: 'text/plain',
      }),
    deleteObject: (key: string): Promise<void> => {
      deleted.push(key);
      return Promise.resolve();
    },
  };
  const jobs = new RecordingJobProducer();
  const analytics = {
    ...noopAnalytics,
    capture: (event: AnalyticsEvent) => {
      events.push(event);
    },
  };
  const handler = new ProcessUploadHandler(
    store,
    objects,
    jobs,
    new FixedClock(new Date('2026-09-24T08:00:00Z')),
    analytics,
    testSettings(features),
    null,
  );
  return { handler, store, deleted, jobs, events };
}

/** A file an operator uploaded in the console: public, keyed by its own id. */
function operatorUpload(): StoredDocument {
  return upload({
    origin: 'captured',
    ownerOrganizationId: null,
    sourceKey: `console:${DOCUMENT}`,
  });
}

const payload = { documentId: DOCUMENT, organizationId: ORG, noticeId: 'OP00000001' };
const head = {
  size: Buffer.byteLength(TEXT),
  contentType: 'text/plain',
  etag: null,
  lastModified: null,
};

describe('ProcessUploadHandler', () => {
  it('verifies, extracts and stores the upload, then queues private extraction and indexing', async () => {
    const { handler, store, jobs, events } = setup(upload(), { ok: true, head });
    const result = await handler.handle(
      payload,
      testContext({ queue: 'harvest', name: 'process-upload' }),
    );
    expect(result).toMatchObject({ status: 'fetched', format: 'text' });
    expect(store.saved[0]?.bytes.storageKey).toBe(`uploads/${ORG}/${DOCUMENT}`);
    expect(store.saved[0]?.bytes.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(jobs.named('extract-upload')[0]?.inputs).toEqual([payload]);
    expect(jobs.named('index-document')[0]?.inputs).toEqual([{ documentId: DOCUMENT }]);
    expect(events[0]).toMatchObject({ event: 'upload_processed', organizationId: ORG });
  });

  it('hands the tender document of an expert search to its reading, and indexes it nowhere', async () => {
    const { handler, jobs } = setup(upload(), { ok: true, head });
    const search = '0b0f3c3e-1f5a-4d6a-9d2e-2b8f6c1a9e11';
    const result = await handler.handle(
      { documentId: DOCUMENT, organizationId: ORG, expertSearchId: search },
      testContext({ queue: 'harvest', name: 'process-upload' }),
    );
    expect(result).toMatchObject({ status: 'fetched', followUps: ['read-expert-search'] });
    expect(jobs.named('read-expert-search')[0]?.inputs).toEqual([
      { searchId: search, documentId: DOCUMENT, organizationId: ORG },
    ]);
    // It belongs to no notice: nothing extracts it for one, and no search leads to it.
    expect(jobs.named('extract-upload')).toEqual([]);
    expect(jobs.named('index-document')).toEqual([]);
  });

  it('leaves a refused expert-search document to the search to report, without a tender notification', async () => {
    const { handler, store } = setup(upload(), { ok: false, reason: 'size_mismatch' });
    await expect(
      handler.handle(
        {
          documentId: DOCUMENT,
          organizationId: ORG,
          expertSearchId: '0b0f3c3e-1f5a-4d6a-9d2e-2b8f6c1a9e11',
        },
        testContext(),
      ),
    ).resolves.toMatchObject({ status: 'rejected', code: 'document_rejected' });
    expect(store.rejected).toHaveLength(1);
    expect(store.notified).toEqual([]);
  });

  it('never processes a document for an organization that does not own it', async () => {
    const { handler } = setup(upload({ ownerOrganizationId: 'org_other' }), { ok: true, head });
    await expect(handler.handle(payload, testContext())).rejects.toBeInstanceOf(UnrecoverableError);
  });

  it('rejects a missing object as incomplete and tells the uploader', async () => {
    const { handler, store, deleted, jobs } = setup(upload(), { ok: false, reason: 'missing' });
    await expect(handler.handle(payload, testContext())).resolves.toMatchObject({
      status: 'rejected',
      code: 'upload_incomplete',
    });
    expect(deleted).toEqual([]);
    expect(jobs.calls).toEqual([]);
    expect(store.notified[0]).toMatchObject({
      userId: 'user_1',
      type: 'document_failed',
      payload: {
        documentId: DOCUMENT,
        noticeId: 'OP00000001',
        filename: 'experience.txt',
        code: 'upload_incomplete',
      },
    });
  });

  it('rejects and deletes bytes whose size or type differs from what was signed', async () => {
    for (const reason of ['size_mismatch', 'type_mismatch'] as const) {
      const { handler, store, deleted } = setup(upload(), { ok: false, reason });
      await expect(handler.handle(payload, testContext())).resolves.toMatchObject({
        code: 'document_rejected',
      });
      expect(deleted).toEqual([`uploads/${ORG}/${DOCUMENT}`]);
      expect(store.rejected[0]).toContain('document_rejected');
    }
  });

  it('rejects an upload with no declared size or type before touching storage', async () => {
    const { handler, deleted } = setup(upload({ sizeBytes: null }), { ok: true, head });
    await expect(handler.handle(payload, testContext())).resolves.toMatchObject({
      code: 'upload_incomplete',
    });
    expect(deleted).toEqual([]);
    expect(declarationProblem(upload({ sizeBytes: 0 }))?.code).toBe('document_too_large');
  });

  it('is idempotent: an upload already processed is left alone', async () => {
    const { handler, store } = setup(upload({ status: 'fetched' }), { ok: true, head });
    await expect(handler.handle(payload, testContext())).resolves.toEqual({
      skipped: 'already_processed',
      status: 'fetched',
    });
    expect(store.saved).toEqual([]);
  });

  it('processes an operator’s file as a public document of the notice it was uploaded for', async () => {
    const { handler, store, jobs, events } = setup(
      operatorUpload(),
      { ok: true, head },
      {
        indexing: true,
      },
    );
    const job = { documentId: DOCUMENT, noticeId: 'MAN-7Q2K9D4XWE' };
    await expect(handler.handle(job, testContext())).resolves.toMatchObject({ status: 'fetched' });
    expect(store.saved[0]?.bytes.storageKey).toBe(`uploads/console/${DOCUMENT}`);
    expect(jobs.named('extract-upload')).toEqual([]);
    expect(jobs.named('index-document')[0]?.inputs).toEqual([{ documentId: DOCUMENT }]);
    expect(events).toEqual([]);
  });

  it('keeps operator jobs and organization uploads apart', async () => {
    const job = { documentId: DOCUMENT, noticeId: 'MAN-7Q2K9D4XWE' };
    const { handler: forOrganization } = setup(upload(), { ok: true, head });
    await expect(forOrganization.handle(job, testContext())).rejects.toBeInstanceOf(
      UnrecoverableError,
    );
    const { handler: forOperator } = setup(operatorUpload(), { ok: true, head });
    await expect(forOperator.handle(payload, testContext())).rejects.toBeInstanceOf(
      UnrecoverableError,
    );
  });

  it('rejects an operator’s missing object without a vendor notification', async () => {
    const { handler, store } = setup(operatorUpload(), { ok: false, reason: 'missing' });
    const job = { documentId: DOCUMENT, noticeId: 'MAN-7Q2K9D4XWE' };
    await expect(handler.handle(job, testContext())).resolves.toMatchObject({
      code: 'upload_incomplete',
    });
    expect(store.notified).toEqual([]);
  });

  it('skips a document the API has since deleted', async () => {
    const { handler } = setup(null, { ok: true, head });
    await expect(handler.handle(payload, testContext())).resolves.toEqual({ skipped: 'missing' });
  });
});
