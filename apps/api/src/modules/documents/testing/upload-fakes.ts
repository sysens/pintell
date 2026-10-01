import { Test } from '@nestjs/testing';
import type { RelationshipTuple } from '@pintell/authz';
import type { DocumentStatus } from '@pintell/contracts';
import type { Executor } from '@pintell/db';
import type { UploadRequest, UploadVerification } from '@pintell/documents/storage';

import type { Principal } from '../../../common/auth/principal.js';
import { type AuditEntry, AuditService } from '../../../infrastructure/audit/audit.service.js';
import { AUTHZ } from '../../../infrastructure/authz/authz.tokens.js';
import { PermissionsService } from '../../../infrastructure/authz/permissions.service.js';
import { JobsService } from '../../../infrastructure/queue/jobs.service.js';
import { OBJECT_STORE } from '../../../infrastructure/storage/storage.module.js';
import { NoticeCatalogRepository } from '../../catalog/notice-catalog.repository.js';
import { FakePermissions } from '../../catalog/testing/fixtures.js';
import {
  type DocumentStateRecord,
  DocumentStatesRepository,
} from '../document-states.repository.js';
import {
  type NewFileUpload,
  type NewUrlUpload,
  type OwnedUpload,
  UploadsRepository,
} from '../uploads.repository.js';
import { type UploadActor, UploadsService } from '../uploads.service.js';
import { OWN_ORG, stateRecord, UPLOAD_ID } from './fakes.js';

export const principal: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: OWN_ORG,
  organizationRole: 'member',
};
export const actor: UploadActor = {
  principal,
  requestId: 'req_1',
  client: { ip: null, userAgent: null },
};
const tx: Executor = {} as Executor;

export class FakeUploads implements Pick<
  UploadsRepository,
  | 'transaction'
  | 'createFileUpload'
  | 'createUrlUpload'
  | 'findOwnedUpload'
  | 'markPending'
  | 'markRejected'
> {
  readonly status = new Map<string, DocumentStatus>();
  readonly files: NewFileUpload[] = [];
  readonly links: NewUrlUpload[] = [];

  transaction<Result>(work: (executor: Executor) => Promise<Result>): Promise<Result> {
    return work(tx);
  }
  createFileUpload(input: NewFileUpload): Promise<void> {
    this.files.push(input);
    this.status.set(input.documentId, 'awaiting_upload');
    return Promise.resolve();
  }
  createUrlUpload(input: NewUrlUpload): Promise<{ documentId: string; created: boolean }> {
    this.links.push(input);
    this.status.set(input.documentId, 'pending');
    return Promise.resolve({ documentId: input.documentId, created: true });
  }
  findOwnedUpload(
    documentId: string,
    noticeId: string,
    organizationId: string,
  ): Promise<OwnedUpload | null> {
    const status = this.status.get(documentId);
    return Promise.resolve(
      status === undefined || noticeId !== 'OP1' || organizationId !== OWN_ORG
        ? null
        : { id: documentId, status, sizeBytes: 2048, contentType: 'application/pdf' },
    );
  }
  markPending(documentId: string): Promise<boolean> {
    const moved = this.status.get(documentId) === 'awaiting_upload';
    this.status.set(documentId, 'pending');
    return Promise.resolve(moved);
  }
  markRejected(documentId: string): Promise<void> {
    this.status.set(documentId, 'rejected');
    return Promise.resolve();
  }
}

const landed: UploadVerification = {
  ok: true,
  head: { size: 2048, contentType: 'application/pdf', etag: null, lastModified: null },
};

export async function setUp(verification: UploadVerification = landed) {
  const uploads = new FakeUploads();
  const tuples: RelationshipTuple[] = [];
  const audits: AuditEntry[] = [];
  const jobs: { name: string; input: object }[] = [];
  const presigned: UploadRequest[] = [];
  const deleted: string[] = [];
  const states = {
    byId: (id: string): Promise<DocumentStateRecord | null> => {
      const status = uploads.status.get(id);
      return Promise.resolve(
        status === undefined ? null : stateRecord({ id, status, runStatus: null }),
      );
    },
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      UploadsService,
      { provide: UploadsRepository, useValue: uploads },
      { provide: DocumentStatesRepository, useValue: states },
      {
        provide: NoticeCatalogRepository,
        useValue: { findRef: (id: string) => Promise.resolve(id === 'OP1' ? { id } : null) },
      },
      {
        provide: OBJECT_STORE,
        useValue: {
          presignUpload: (request: UploadRequest) => {
            presigned.push(request);
            return Promise.resolve({
              ok: true,
              upload: {
                method: 'PUT',
                url: `https://r2.example/uploads/${request.organizationId}/${request.documentId}?sig=1`,
                key: `uploads/${request.organizationId}/${request.documentId}`,
                headers: {
                  'content-type': request.contentType,
                  'content-length': String(request.contentLength),
                },
                expiresAt: new Date('2026-09-24T08:10:00.000Z'),
              },
            });
          },
          verifyUpload: () => Promise.resolve(verification),
          deleteObject: (key: string) => {
            deleted.push(key);
            return Promise.resolve();
          },
        },
      },
      {
        provide: AUTHZ,
        useValue: {
          writeRelationships: (written: RelationshipTuple[]) => {
            tuples.push(...written);
            return Promise.resolve({ snapToken: 's' });
          },
        },
      },
      {
        provide: PermissionsService,
        useValue: new FakePermissions(new Set([`document:${UPLOAD_ID}#view@user_1`])),
      },
      {
        provide: AuditService,
        useValue: { record: (entry: AuditEntry) => Promise.resolve(void audits.push(entry)) },
      },
      {
        provide: JobsService,
        useValue: {
          enqueue: (_queue: string, name: string, input: object) => {
            jobs.push({ name, input });
            return Promise.resolve({ id: 'job_1', queue: 'harvest', name, deduplicated: false });
          },
        },
      },
    ],
  }).compile();
  return {
    service: moduleRef.get(UploadsService),
    uploads,
    tuples,
    audits,
    jobs,
    presigned,
    deleted,
  };
}

export const pdf = {
  filename: 'ToR.pdf',
  contentType: 'application/pdf',
  sizeBytes: 2048,
  kind: 'tor',
} as const;
