import { Test } from '@nestjs/testing';
import { documentFileSchema, documentStateSchema, tenderDocumentsSchema } from '@pintell/contracts';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';

import type { Principal } from '../../common/auth/principal.js';
import { notFound } from '../../common/errors/app-error.js';
import { PermissionsService } from '../../infrastructure/authz/permissions.service.js';
import { OBJECT_STORE } from '../../infrastructure/storage/storage.module.js';
import { NoticeCatalogRepository } from '../catalog/notice-catalog.repository.js';
import { FakePermissions } from '../catalog/testing/fixtures.js';
import { ProjectsService } from '../projects/projects.service.js';
import { DocumentsController, TenderDocumentsController } from './documents.controller.js';
import { DocumentsService } from './documents.service.js';
import { MirroredBytes } from './mirrored-bytes.js';
import { DocumentStatesRepository, visibleDocument } from './document-states.repository.js';
import {
  FakeStates,
  FOREIGN_ID,
  MIRRORED_ID,
  OWN_ORG,
  stateRecord,
  UPLOAD_ID,
} from './testing/fakes.js';
import { UploadsService } from './uploads.service.js';

const principal: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: OWN_ORG,
  organizationRole: 'member',
};
const VIEW_OWN = `document:${UPLOAD_ID}#view@user_1`;
const withId: Pick<FastifyRequest, 'id'> = { id: 'req_1' };
const request = withId as FastifyRequest;

async function setUp(grants: readonly string[] = [VIEW_OWN]) {
  const states = new FakeStates();
  const permissions = new FakePermissions(new Set(grants));
  const signed: { key: string; filename: string }[] = [];
  const store = {
    presignDownload: (key: string, options: { filename: string }): Promise<string> => {
      signed.push({ key, filename: options.filename });
      return Promise.resolve(`https://r2.example/${key}?X-Amz-Signature=abc`);
    },
  };
  const moduleRef = await Test.createTestingModule({
    controllers: [DocumentsController, TenderDocumentsController],
    providers: [
      DocumentsService,
      { provide: DocumentStatesRepository, useValue: states },
      {
        provide: NoticeCatalogRepository,
        useValue: {
          findRef: (id: string) =>
            Promise.resolve(id === 'OP1' ? { id, source: 'worldbank', projectId: null } : null),
        },
      },
      {
        provide: ProjectsService,
        useValue: { forTender: () => Promise.resolve({ state: 'none' }) },
      },
      { provide: PermissionsService, useValue: permissions },
      { provide: OBJECT_STORE, useValue: store },
      // The mirror is off here: a row without bytes is not found, as before it.
      { provide: MirroredBytes, useValue: { missing: () => Promise.resolve(notFound()) } },
      { provide: UploadsService, useValue: {} },
    ],
  }).compile();
  return {
    documents: moduleRef.get(DocumentsController),
    tenders: moduleRef.get(TenderDocumentsController),
    states,
    permissions,
    signed,
  };
}

describe('document visibility', () => {
  it('filters in SQL to mirrored rows or the caller’s own uploads', () => {
    const query = new PgDialect({ casing: 'snake_case' }).sqlToQuery(visibleDocument(OWN_ORG));
    expect(query.sql).toBe(
      '("documents"."owner_organization_id" is null or "documents"."owner_organization_id" = $1)',
    );
    expect(query.params).toEqual([OWN_ORG]);
  });

  it('answers 404 for another organization’s upload without disclosing it', async () => {
    const { documents, permissions } = await setUp();
    await expect(documents.state(FOREIGN_ID, principal)).rejects.toMatchObject({ status: 404 });
    await expect(documents.file(FOREIGN_ID, principal)).rejects.toMatchObject({ status: 404 });
    expect(permissions.asked).toEqual([]);
  });

  it('answers 404 when Permify no longer grants the owner’s member the document', async () => {
    const { documents } = await setUp([]);
    await expect(documents.state(UPLOAD_ID, principal)).rejects.toMatchObject({ status: 404 });
  });

  it('shows an own upload after the Permify check, and a mirrored one without it', async () => {
    const { documents, permissions } = await setUp();
    const own = await documents.state(UPLOAD_ID, principal);
    expect(documentStateSchema.parse(own)).toEqual(own);
    expect(own).toMatchObject({
      stage: 'ready',
      filename: 'ToR.pdf',
      extraction: { state: 'done' },
    });
    const mirrored = await documents.state(MIRRORED_ID, principal);
    expect(mirrored).toMatchObject({ origin: 'mirrored', filename: null, extraction: null });
    expect(permissions.asked).toEqual([VIEW_OWN]);
  });

  it('never queries with an id that cannot be a document', async () => {
    const { documents, states } = await setUp();
    await expect(documents.state('doc_1', principal)).rejects.toMatchObject({ status: 404 });
    expect(states.lookups).toBe(0);
  });
});

describe('GET /v1/documents/:id/file', () => {
  it('signs a short-lived GET for the stored object under its file name', async () => {
    const { documents, signed } = await setUp();
    const file = await documents.file(UPLOAD_ID, principal);
    expect(documentFileSchema.parse(file)).toEqual(file);
    expect(signed).toEqual([{ key: `uploads/${OWN_ORG}/${UPLOAD_ID}`, filename: 'ToR.pdf' }]);
    expect(file.filename).toBe('ToR.pdf');
  });

  it('answers 404 while no bytes are stored', async () => {
    const { documents, states } = await setUp();
    states.rows[0] = stateRecord({ status: 'awaiting_upload', storageKey: null });
    await expect(documents.file(UPLOAD_ID, principal)).rejects.toMatchObject({ status: 404 });
  });
});

describe('GET /v1/tenders/:id/documents', () => {
  it('splits mirrored documents from this organization’s uploads', async () => {
    const { tenders } = await setUp();
    const result = await tenders.list('OP1', principal, request);
    expect(tenderDocumentsSchema.parse(result)).toEqual(result);
    expect(result.mirrored.map((document) => document.id)).toEqual([MIRRORED_ID]);
    expect(result.uploads.map((document) => document.id)).toEqual([UPLOAD_ID]);
    expect(result.canExtract).toBe(true);
    expect(result.requestContact).toBeNull();
  });

  it('names who to ask only while nothing readable is held', async () => {
    const { tenders, states } = await setUp();
    states.rows.splice(0, states.rows.length, stateRecord({ status: 'no_text', textChars: 0 }));
    const result = await tenders.list('OP1', principal, request);
    expect(result.canExtract).toBe(false);
    expect(result.requestContact).toEqual({
      name: 'PMU',
      organization: 'Ministry of Water',
      email: 'pmu@water.uz',
      phone: null,
      address: null,
      website: null,
    });
  });

  it('answers 404 for an unknown tender', async () => {
    const { tenders } = await setUp();
    await expect(tenders.list('OP404', principal, request)).rejects.toMatchObject({
      status: 404,
    });
  });
});
