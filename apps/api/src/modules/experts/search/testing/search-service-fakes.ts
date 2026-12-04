import { Test } from '@nestjs/testing';
import type { RelationshipTuple } from '@pintell/authz';
import type { DocumentStatus, StoredPositionConfirmation } from '@pintell/contracts';
import type { Executor } from '@pintell/db';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { UploadRequest, UploadVerification } from '@pintell/documents/storage';

import type { Principal } from '../../../../common/auth/principal.js';
import { type AuditEntry, AuditService } from '../../../../infrastructure/audit/audit.service.js';
import { AUTHZ } from '../../../../infrastructure/authz/authz.tokens.js';
import { PermissionsService } from '../../../../infrastructure/authz/permissions.service.js';
import { JobsService } from '../../../../infrastructure/queue/jobs.service.js';
import { OBJECT_STORE } from '../../../../infrastructure/storage/storage.module.js';
import { FakePermissions } from '../../../catalog/testing/fixtures.js';
import { UploadsRepository } from '../../../documents/uploads.repository.js';
import type { UploadActor } from '../../../documents/uploads.service.js';
import { DirectoryRepository } from '../../directory.repository.js';
import type { CardBase } from '../../expert-view.js';
import { ExpertsService } from '../../experts.service.js';
import {
  ExpertSearchesRepository,
  type NewSearch,
  type SearchRecord,
} from '../expert-searches.repository.js';
import { ExpertEvidenceRepository, type PositionChecks } from '../expert-evidence.repository.js';
import { ExpertSearchesService } from '../expert-searches.service.js';
import { SeatPools } from '../seat-pools.js';
import {
  card,
  DOCUMENT_ID,
  ENVIRONMENT_SEAT,
  ORG,
  SOCIAL_SEAT,
  DEPUTY_SEAT,
  TEAM_LEADER_SEAT,
} from './search-fakes.js';

const SEATS = [TEAM_LEADER_SEAT, DEPUTY_SEAT, SOCIAL_SEAT, ENVIRONMENT_SEAT];
const dialect = new PgDialect({ casing: 'snake_case' });

export const principal: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: ORG,
  organizationRole: 'member',
};
export const actor: UploadActor = {
  principal,
  requestId: 'req_1',
  client: { ip: null, userAgent: null },
};
export const pdf = {
  filename: 'RFP Supervision.pdf',
  contentType: 'application/pdf',
  sizeBytes: 2048,
} as const;
const landed: UploadVerification = {
  ok: true,
  head: { size: 2048, contentType: 'application/pdf', etag: null, lastModified: null },
};

/** The service over fakes: what was written, signed and queued is returned for the test to read. */
export async function setUp(
  stored: SearchRecord | null = null,
  verification: UploadVerification = landed,
) {
  const created: NewSearch[] = [];
  const status = new Map<string, DocumentStatus>();
  const tuples: RelationshipTuple[] = [];
  const audits: AuditEntry[] = [];
  const jobs: { name: string; input: object }[] = [];
  const presigned: UploadRequest[] = [];
  /** What members confirmed, by position id, on top of what the stored search holds. */
  const confirmed: Record<string, StoredPositionConfirmation> = {};
  const pooled = [
    card({ fullName: 'Zoe Leader', briefInfo: 'Team Leader', experienceYears: 20 }),
    card({ fullName: 'Adam Other', briefInfo: 'Site Engineer' }),
  ];
  /** What an evidence check left for a position, by position id; none unless a test puts it there. */
  const checks = new Map<string, PositionChecks>();
  /** The values each candidate query was asked with: seat ids, then role slugs. */
  const conditions: (readonly string[])[] = [];
  const moduleRef = await Test.createTestingModule({
    providers: [
      ExpertSearchesService,
      SeatPools,
      {
        provide: ExpertEvidenceRepository,
        useValue: {
          read: (_searchId: string, positionIds: readonly string[]) =>
            Promise.resolve(
              new Map(positionIds.flatMap((id) => (checks.has(id) ? [[id, checks.get(id)]] : []))),
            ),
        },
      },
      {
        provide: ExpertSearchesRepository,
        useValue: {
          create: (input: NewSearch) => Promise.resolve(void created.push(input)),
          find: (searchId: string, organizationId: string) =>
            Promise.resolve(
              stored?.id !== searchId || organizationId !== ORG
                ? null
                : {
                    ...stored,
                    status: status.get(stored.documentId) ?? stored.status,
                    confirmations: { ...stored.confirmations, ...confirmed },
                  },
            ),
          confirm: (
            _searchId: string,
            _organizationId: string,
            positionId: string,
            confirmation: StoredPositionConfirmation,
          ) => Promise.resolve(void (confirmed[positionId] = confirmation)),
          userNames: (ids: readonly string[]) =>
            Promise.resolve(
              new Map(ids.includes('user_1') ? [['user_1', 'Aziza Karimova'] as const] : []),
            ),
          list: () => Promise.resolve(stored === null ? [] : [stored]),
          seats: (slugs: readonly string[]) =>
            Promise.resolve(SEATS.filter((seat) => slugs.includes(seat.slug))),
        },
      },
      {
        provide: UploadsRepository,
        useValue: {
          transaction: <Result>(work: (tx: Executor) => Promise<Result>) => work({} as Executor),
          markPending: (documentId: string) => {
            status.set(documentId, 'pending');
            return Promise.resolve(true);
          },
          markRejected: (documentId: string) =>
            Promise.resolve(void status.set(documentId, 'rejected')),
        },
      },
      {
        provide: DirectoryRepository,
        useValue: {
          page: (given: readonly SQL[]): Promise<CardBase[]> => {
            conditions.push(given.flatMap((one) => dialect.sqlToQuery(one).params.map(String)));
            return Promise.resolve(
              pooled.map((entry) => ({
                id: entry.id,
                fullName: entry.fullName,
                photoKey: null,
                briefInfo: entry.briefInfo,
                linkedinUrl: null,
                category: null,
                updatedAt: new Date(entry.updatedAt),
              })),
            );
          },
          count: () => Promise.resolve(137),
        },
      },
      {
        provide: ExpertsService,
        useValue: {
          cardsWithParts: (bases: readonly CardBase[]) =>
            Promise.resolve({
              cards: pooled.filter((entry) => bases.some((base) => base.id === entry.id)),
              parts: { roles: [], terms: [], languages: [], periods: [], degrees: [] },
            }),
        },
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
                headers: { 'content-type': request.contentType },
                expiresAt: new Date('2026-11-14T10:10:00.000Z'),
              },
            });
          },
          verifyUpload: () => Promise.resolve(verification),
          deleteObject: () => Promise.resolve(),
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
        useValue: new FakePermissions(new Set([`document:${DOCUMENT_ID}#view@user_1`])),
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
    service: moduleRef.get(ExpertSearchesService),
    checks,
    created,
    tuples,
    audits,
    jobs,
    presigned,
    conditions,
    confirmed,
  };
}
