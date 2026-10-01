import { type FetchOutcome, HostThrottle } from '@pintell/documents/fetch';
import type { StoredObject } from '@pintell/documents/storage';
import { describe, expect, it } from 'vitest';

import type { FeatureFlags } from '../../config/env.js';
import {
  FixedClock,
  RecordingJobProducer,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import type { AttemptFailure, ExtractedContent } from './document-outcome.js';
import { DocumentStore, type StoredBytes, type StoredDocument } from './document-store.js';
import { FetchDocumentHandler } from './fetch-document.handler.js';

const DOCUMENT = '6f1c1c52-8b9e-4a53-a0b8-1d7c9e2f4a11';
const TEXT =
  'Section III. Qualification criteria: average annual turnover of USD 2 million. '.repeat(5);
const now = new Date('2026-09-24T08:00:00.000Z');

class MemoryDocuments extends DocumentStore {
  readonly failures: AttemptFailure[] = [];
  readonly saved: { bytes: StoredBytes; content: ExtractedContent; attempts: number }[] = [];

  constructor(private readonly document: StoredDocument) {
    super();
  }

  load(): Promise<StoredDocument | null> {
    return Promise.resolve(this.document);
  }

  recordFailure(_id: string, failure: AttemptFailure): Promise<void> {
    this.failures.push(failure);
    return Promise.resolve();
  }

  saveContent(
    _id: string,
    bytes: StoredBytes,
    content: ExtractedContent,
    attempts: number,
  ): Promise<void> {
    this.saved.push({ bytes, content, attempts });
    return Promise.resolve();
  }

  markRejected(): Promise<void> {
    return Promise.resolve();
  }

  readonly notifications: { userId: string; organizationId: string; type: string }[] = [];

  openNoticesLinking(): Promise<string[]> {
    return Promise.resolve(['OP00000001']);
  }

  notify(userId: string, organizationId: string, type: string): Promise<void> {
    this.notifications.push({ userId, organizationId, type });
    return Promise.resolve();
  }

  linkedNotice(): Promise<string | null> {
    return Promise.resolve('OP00000001');
  }
}

function mirrored(overrides: Partial<StoredDocument> = {}): StoredDocument {
  return {
    id: DOCUMENT,
    origin: 'mirrored',
    url: 'https://borrower.test/tor.txt',
    status: 'pending',
    attempts: 1,
    ownerOrganizationId: null,
    sourceKey: null,
    uploadedByUserId: null,
    contentType: null,
    sizeBytes: null,
    filename: null,
    ...overrides,
  };
}

function setup(
  document: StoredDocument,
  outcome: FetchOutcome,
  features: Partial<FeatureFlags> = {},
) {
  const store = new MemoryDocuments(document);
  const jobs = new RecordingJobProducer();
  const fetched: string[] = [];
  const handler = new FetchDocumentHandler(
    store,
    {
      fetch: (url: string) => {
        fetched.push(url);
        return Promise.resolve(outcome);
      },
    },
    new HostThrottle({ delayMs: 0 }),
    {
      putContent: (bytes: Uint8Array): Promise<StoredObject> =>
        Promise.resolve({
          key: 'documents/ab/abc.txt',
          sha256: 'a'.repeat(64),
          size: bytes.byteLength,
          created: true,
        }),
    },
    jobs,
    new FixedClock(now),
    testSettings(features),
    null,
  );
  return { handler, store, jobs, fetched };
}

const ok: FetchOutcome = {
  kind: 'ok',
  bytes: new TextEncoder().encode(TEXT),
  contentType: 'text/plain; charset=utf-8',
  finalUrl: 'https://borrower.test/files/Terms%20of%20Reference.txt',
  status: 200,
  sha256: 'a'.repeat(64),
  format: 'text',
};
const context = testContext({ queue: 'harvest', name: 'fetch-document' });

describe('FetchDocumentHandler', () => {
  it('stores the bytes, the text and the name the host served them under', async () => {
    const { handler, store, jobs } = setup(mirrored(), ok);
    await expect(handler.handle({ documentId: DOCUMENT }, context)).resolves.toMatchObject({
      status: 'fetched',
      format: 'text',
      followUps: [],
    });
    expect(store.saved[0]).toMatchObject({
      attempts: 2,
      bytes: {
        storageKey: 'documents/ab/abc.txt',
        httpStatus: 200,
        filename: 'Terms of Reference.txt',
      },
      content: { status: 'fetched', text: TEXT.trim() },
    });
    expect(jobs.calls).toEqual([]);
  });

  it('hands a readable document to indexing and to extraction of the open notices linking it', async () => {
    const { handler, jobs } = setup(mirrored(), ok, { indexing: true, extraction: true });
    await handler.handle({ documentId: DOCUMENT }, context);
    expect(jobs.named('index-document')[0]?.inputs).toEqual([{ documentId: DOCUMENT }]);
    expect(jobs.named('extract-notice')[0]?.inputs).toEqual([
      { noticeId: 'OP00000001', layers: ['L1'], reason: 'new_document' },
    ]);
  });

  it('records an unreachable host with its retry time instead of failing the job', async () => {
    const { handler, store } = setup(mirrored(), {
      kind: 'unreachable',
      reason: 'connect_failed',
      detail: 'ECONNREFUSED',
    });
    const result = await handler.handle({ documentId: DOCUMENT }, context);
    expect(result).toMatchObject({ status: 'unreachable', attempts: 2 });
    expect(store.failures[0]?.nextAttemptAt?.getTime()).toBe(now.getTime() + 4 * 3_600_000);
    expect(store.saved).toEqual([]);
  });

  it('does not request a document already settled, or anything while harvesting is off', async () => {
    const settled = setup(mirrored({ status: 'fetched' }), ok);
    await expect(settled.handler.handle({ documentId: DOCUMENT }, context)).resolves.toEqual({
      skipped: 'settled',
      status: 'fetched',
    });
    const off = setup(mirrored(), ok, { harvest: false });
    await expect(off.handler.handle({ documentId: DOCUMENT }, context)).resolves.toEqual({
      skipped: 'disabled',
    });
    expect([...settled.fetched, ...off.fetched]).toEqual([]);
  });

  it('never fetches a file upload: its bytes arrive through R2', async () => {
    const { handler, fetched } = setup(
      mirrored({ origin: 'uploaded', url: null, ownerOrganizationId: 'org_1' }),
      ok,
    );
    await expect(handler.handle({ documentId: DOCUMENT }, context)).resolves.toEqual({
      skipped: 'no_url',
    });
    expect(fetched).toEqual([]);
  });
});

describe('FetchDocumentHandler — URLs a vendor submitted', () => {
  const submission = mirrored({
    origin: 'uploaded',
    ownerOrganizationId: 'org_1',
    uploadedByUserId: 'user_1',
  });

  it('fetches even while mirror harvesting is off and hands the text to private extraction', async () => {
    const { handler, jobs } = setup(submission, ok, { harvest: false, indexing: false });
    await expect(handler.handle({ documentId: DOCUMENT }, context)).resolves.toMatchObject({
      status: 'fetched',
      followUps: ['extract-upload', 'index-document'],
    });
    expect(jobs.named('extract-upload')[0]?.inputs).toEqual([
      { documentId: DOCUMENT, organizationId: 'org_1', noticeId: 'OP00000001' },
    ]);
    expect(jobs.named('extract-notice')).toEqual([]);
  });

  it('answers a failure at once: no retry ladder, the vendor is notified', async () => {
    const { handler, store } = setup(submission, {
      kind: 'unreachable',
      reason: 'connect_failed',
      detail: 'ECONNREFUSED',
    });
    await expect(handler.handle({ documentId: DOCUMENT }, context)).resolves.toMatchObject({
      status: 'unreachable',
      retryAt: null,
    });
    expect(store.failures[0]?.nextAttemptAt).toBeNull();
    expect(store.notifications).toEqual([
      { userId: 'user_1', organizationId: 'org_1', type: 'document_failed' },
    ]);
  });
});
