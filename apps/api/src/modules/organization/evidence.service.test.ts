import type { VendorCapability } from '@pintell/contracts';
import type { PresignedUpload, UploadVerification } from '@pintell/documents/storage';
import { describe, expect, it } from 'vitest';

import type { Principal } from '../../common/auth/principal.js';
import { AppError } from '../../common/errors/app-error.js';
import { silentLog } from '../../common/logging/log-sink.js';
import type { AuditEntry, ClientInfo } from '../../infrastructure/audit/audit.service.js';
import { FakeJobs } from '../console/testing/console-fakes.js';
import { type EvidenceInsert, type EvidenceRow, withoutEvidence } from './evidence.repository.js';
import {
  type EvidenceObjects,
  EvidenceService,
  type EvidenceStore,
  MAX_EVIDENCE_BYTES_TOTAL,
} from './evidence.service.js';

const NOW = new Date('2026-10-06T10:00:00Z');
const principal: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: 'org_1',
  organizationRole: 'admin',
};
const client: ClientInfo = { ip: null, userAgent: null };

class MemoryEvidence implements EvidenceStore {
  readonly rows: EvidenceRow[] = [];
  list(organizationId: string): Promise<EvidenceRow[]> {
    return Promise.resolve(this.rows.filter((row) => row.organizationId === organizationId));
  }
  find(organizationId: string, id: string): Promise<EvidenceRow | null> {
    const row = this.rows.find((r) => r.organizationId === organizationId && r.id === id);
    return Promise.resolve(row ?? null);
  }
  create(values: EvidenceInsert): Promise<EvidenceRow> {
    const row: EvidenceRow = {
      id: values.id ?? 'generated',
      organizationId: values.organizationId,
      evidenceType: values.evidenceType,
      label: values.label ?? null,
      filename: values.filename,
      contentType: values.contentType,
      sizeBytes: values.sizeBytes,
      status: 'awaiting_upload',
      issuedOn: values.issuedOn ?? null,
      uploadedByUserId: values.uploadedByUserId ?? null,
      createdAt: NOW,
      storedAt: null,
    };
    this.rows.push(row);
    return Promise.resolve(row);
  }
  markStored(organizationId: string, id: string, now: Date): Promise<EvidenceRow | null> {
    const row = this.rows.find((r) => r.organizationId === organizationId && r.id === id);
    if (row === undefined) {
      return Promise.resolve(null);
    }
    Object.assign(row, { status: 'stored', storedAt: now });
    return Promise.resolve(row);
  }
  usage(organizationId: string): Promise<{ documents: number; bytes: number }> {
    const own = this.rows.filter((row) => row.organizationId === organizationId);
    return Promise.resolve({
      documents: own.length,
      bytes: own.reduce((sum, row) => sum + row.sizeBytes, 0),
    });
  }
  dropAbandoned(organizationId: string, before: Date): Promise<string[]> {
    const abandoned = this.rows.filter(
      (row) =>
        row.organizationId === organizationId &&
        row.status === 'awaiting_upload' &&
        row.createdAt < before,
    );
    for (const row of abandoned) {
      this.rows.splice(this.rows.indexOf(row), 1);
    }
    return Promise.resolve(abandoned.map((row) => row.id));
  }
  remove(organizationId: string, id: string): Promise<boolean> {
    const index = this.rows.findIndex((r) => r.organizationId === organizationId && r.id === id);
    if (index >= 0) {
      this.rows.splice(index, 1);
    }
    return Promise.resolve(index >= 0);
  }
}

class FakeObjects implements EvidenceObjects {
  verification: UploadVerification = { ok: false, reason: 'missing' };
  readonly deleted: string[] = [];
  presignObjectUpload(request: { key: string; contentType: string }): Promise<PresignedUpload> {
    return Promise.resolve({
      method: 'PUT',
      url: `https://storage.test/${request.key}`,
      key: request.key,
      headers: { 'content-type': request.contentType, 'content-length': '10' },
      expiresAt: new Date(NOW.getTime() + 600_000),
    });
  }
  verifyUpload(): Promise<UploadVerification> {
    return Promise.resolve(this.verification);
  }
  presignDownload(key: string): Promise<string> {
    return Promise.resolve(`https://storage.test/${key}?download`);
  }
  deleteObject(key: string): Promise<void> {
    this.deleted.push(key);
    return Promise.resolve();
  }
}

function setup() {
  const store = new MemoryEvidence();
  const objects = new FakeObjects();
  const audit: AuditEntry[] = [];
  const jobs = new FakeJobs();
  const record = (entry: AuditEntry): Promise<void> => {
    audit.push(entry);
    return Promise.resolve();
  };
  const service = new EvidenceService(store, objects, { record }, jobs, silentLog);
  return { store, objects, audit, jobs, service };
}

const body = {
  evidenceType: 'contract' as const,
  label: 'Samarkand WSS contract',
  filename: 'contract.pdf',
  contentType: 'application/pdf' as const,
  sizeBytes: 10,
};

describe('EvidenceService', () => {
  it('signs an upload under the organization key and counts the document once verified', async () => {
    const { service, objects, audit, jobs } = setup();
    const ticket = await service.create(principal, 'org_1', body, client);
    expect(ticket.uploadUrl).toBe(`https://storage.test/evidence/org_1/${ticket.documentId}`);
    expect(audit.map((entry) => entry.action)).toEqual(['evidence.upload']);
    await expect(service.complete('org_1', ticket.documentId, NOW)).rejects.toBeInstanceOf(
      AppError,
    );
    objects.verification = {
      ok: true,
      head: { size: 10, contentType: 'application/pdf', etag: '"e1"', lastModified: NOW },
    };
    const stored = await service.complete('org_1', ticket.documentId, NOW);
    expect(stored).toMatchObject({ status: 'stored', evidenceType: 'contract' });
    expect(jobs.named('recompute-scores')).toEqual([{ organizationId: 'org_1' }]);
    expect((await service.file('org_1', ticket.documentId, NOW)).url).toContain('?download');
  });

  it('never reaches another organization’s document', async () => {
    const { service } = setup();
    const ticket = await service.create(principal, 'org_1', body, client);
    await expect(service.file('org_2', ticket.documentId)).rejects.toMatchObject({ status: 404 });
    await expect(
      service.remove(principal, 'org_2', ticket.documentId, client),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('removes the file and the row, and audits the deletion', async () => {
    const { service, store, objects, audit } = setup();
    const ticket = await service.create(principal, 'org_1', body, client);
    await service.remove(principal, 'org_1', ticket.documentId, client);
    expect(store.rows).toEqual([]);
    expect(objects.deleted).toEqual([`evidence/org_1/${ticket.documentId}`]);
    expect(audit.map((entry) => entry.action)).toEqual(['evidence.upload', 'evidence.delete']);
  });
});

describe('EvidenceService limits', () => {
  it('drops uploads abandoned for an hour and refuses past the organization’s ceiling', async () => {
    const { service, store, objects } = setup();
    const ticket = await service.create(principal, 'org_1', body, client, NOW);
    const later = new Date(NOW.getTime() + 2 * 60 * 60 * 1000);
    await service.create(principal, 'org_1', body, client, later);
    expect(store.rows.map((row) => row.id)).not.toContain(ticket.documentId);
    expect(objects.deleted).toContain(`evidence/org_1/${ticket.documentId}`);
    // The second upload is still pending (and counted): the last byte tips it over.
    const huge = { ...body, sizeBytes: MAX_EVIDENCE_BYTES_TOTAL };
    await expect(service.create(principal, 'org_1', huge, client, NOW)).rejects.toMatchObject({
      status: 429,
    });
  });
});

describe('withoutEvidence', () => {
  it('unlinks a deleted document from scalars and records, leaving the rest', () => {
    const capability: VendorCapability = {
      scalars: { date_established: '2009-04-12' },
      collections: { contracts: [{ title: 'a-001', evidence_ids: ['d1', 'd2'] }, { title: 'x' }] },
      evidence: { date_established: ['d1'] },
    };
    expect(withoutEvidence(capability, 'd1')).toEqual({
      scalars: { date_established: '2009-04-12' },
      collections: { contracts: [{ title: 'a-001', evidence_ids: ['d2'] }, { title: 'x' }] },
      evidence: { date_established: [] },
    });
  });
});
