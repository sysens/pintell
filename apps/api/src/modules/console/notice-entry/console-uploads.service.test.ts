import type { UploadVerification } from '@pintell/documents/storage';
import { describe, expect, it } from 'vitest';

import type { DocumentStateRecord } from '../../documents/document-states.repository.js';
import {
  actor,
  AuditRecorder,
  CacheRecorder,
  FakeJobs,
  FakeTransactions,
} from '../testing/console-fakes.js';
import type { ConsoleUpload } from './console-uploads.repository.js';
import { ConsoleUploadsService } from './console-uploads.service.js';
import type { ManualNoticeState } from './manual-notices.repository.js';

const DOCUMENT = 'd0000000-0000-4000-8000-000000000001';
const NOTICE = 'MAN-7Q2K9D4XWE';

const manual: ManualNoticeState = {
  id: NOTICE,
  source: 'other',
  provenance: 'manual',
  contentHash: null,
  category: 'unknown',
  categorySource: null,
  subcategory: null,
  consultingAudience: null,
};

function stateRecord(status: DocumentStateRecord['status']): DocumentStateRecord {
  return {
    id: DOCUMENT,
    kind: 'tor',
    origin: 'captured',
    ownerOrganizationId: null,
    status,
    filename: 'tor.pdf',
    title: 'tor.pdf',
    url: null,
    format: 'pdf',
    contentType: 'application/pdf',
    storageKey: null,
    ifiId: null,
    sizeBytes: 2048,
    pageCount: null,
    textChars: 0,
    hasTextLayer: null,
    textSource: null,
    attempts: 0,
    lastError: null,
    createdAt: new Date('2026-09-24T10:00:00Z'),
    updatedAt: new Date('2026-09-24T10:00:00Z'),
    fetchedAt: null,
    runStatus: null,
    runFinishedAt: null,
    requirementsFound: null,
  };
}

function setup(options: {
  notice?: ManualNoticeState | null;
  upload?: ConsoleUpload | null;
  verification?: UploadVerification;
  isUpload?: boolean;
}) {
  const transactions = new FakeTransactions();
  const created: string[] = [];
  const unlinked: string[] = [];
  const removed: string[] = [];
  const discarded: string[] = [];
  const signed: string[] = [];
  let status: DocumentStateRecord['status'] = options.upload?.status ?? 'awaiting_upload';
  const jobs = new FakeJobs();
  const audit = new AuditRecorder();
  const service = new ConsoleUploadsService(
    {
      transaction: transactions.run,
      create: (input: { documentId: string }) => {
        created.push(input.documentId);
        return Promise.resolve();
      },
      find: () => Promise.resolve(options.upload ?? null),
      markPending: () => {
        status = 'pending';
        return Promise.resolve(true);
      },
      markRejected: () => Promise.resolve(),
    },
    {
      state: () => Promise.resolve(options.notice === undefined ? manual : options.notice),
      unlink: (_notice: string, documentId: string) => {
        unlinked.push(documentId);
        return Promise.resolve(true);
      },
      isConsoleUpload: () => Promise.resolve(options.isUpload ?? true),
      removeDocuments: (ids: readonly string[]) => {
        removed.push(...ids);
        return Promise.resolve();
      },
    },
    { byIdAnyOwner: () => Promise.resolve(stateRecord(status)) },
    {
      presignObjectUpload: (request: {
        key: string;
        contentType: string;
        contentLength: number;
      }) => {
        signed.push(request.key);
        return Promise.resolve({
          method: 'PUT' as const,
          url: `https://storage.test/${request.key}`,
          key: request.key,
          headers: {
            'content-type': request.contentType,
            'content-length': String(request.contentLength),
          },
          expiresAt: new Date('2026-09-24T10:10:00Z'),
        });
      },
      verifyUpload: () =>
        Promise.resolve(options.verification ?? { ok: false as const, reason: 'missing' as const }),
      deleteObject: () => Promise.resolve(),
    },
    {
      discard: (ids: readonly string[]) => {
        discarded.push(...ids);
        return Promise.resolve();
      },
    },
    audit,
    jobs,
    new CacheRecorder(),
  );
  return { service, jobs, audit, created, unlinked, removed, discarded, signed };
}

const body = {
  filename: 'tor.pdf',
  contentType: 'application/pdf' as const,
  sizeBytes: 2048,
  kind: 'tor' as const,
};

describe('ConsoleUploadsService', () => {
  it('signs a PUT under the console folder and records a public, captured file', async () => {
    const { service, created, signed, audit } = setup({});
    const ticket = await service.ticket(NOTICE, body, actor);
    expect(ticket.documentId).toBe(created[0]);
    expect(signed).toEqual([`uploads/console/${ticket.documentId}`]);
    expect(ticket.headers).toEqual({ 'content-type': 'application/pdf', 'content-length': '2048' });
    expect(audit.actions()).toEqual(['notice.upload_create']);
  });

  it('takes files for manual notices only', async () => {
    const { service } = setup({ notice: { ...manual, provenance: 'feed' } });
    await expect(service.ticket(NOTICE, body, actor)).rejects.toMatchObject({ code: 'conflict' });
  });

  it('verifies the landed bytes, then queues processing without an organization', async () => {
    const head = { size: 2048, contentType: 'application/pdf', etag: null, lastModified: null };
    const { service, jobs } = setup({
      upload: {
        id: DOCUMENT,
        status: 'awaiting_upload',
        sizeBytes: 2048,
        contentType: 'application/pdf',
      },
      verification: { ok: true, head },
    });
    const state = await service.complete(NOTICE, DOCUMENT, actor);
    expect(state.status).toBe('pending');
    expect(jobs.named('process-upload')).toEqual([{ documentId: DOCUMENT, noticeId: NOTICE }]);
  });

  it('answers upload_incomplete while the bytes have not landed', async () => {
    const { service, jobs } = setup({
      upload: {
        id: DOCUMENT,
        status: 'awaiting_upload',
        sizeBytes: 2048,
        contentType: 'application/pdf',
      },
    });
    await expect(service.complete(NOTICE, DOCUMENT, actor)).rejects.toMatchObject({
      code: 'upload_incomplete',
    });
    expect(jobs.queued).toEqual([]);
  });

  it('unlinks a document, deleting an operator’s upload with its bytes', async () => {
    const { service, unlinked, removed, discarded } = setup({});
    await service.removeDocument(NOTICE, DOCUMENT, actor);
    expect(unlinked).toEqual([DOCUMENT]);
    expect(removed).toEqual([DOCUMENT]);
    expect(discarded).toEqual([DOCUMENT]);
    const shared = setup({ isUpload: false });
    await shared.service.removeDocument(NOTICE, DOCUMENT, actor);
    expect(shared.removed).toEqual([]);
    expect(shared.discarded).toEqual([]);
  });
});
