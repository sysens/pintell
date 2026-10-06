import { Test } from '@nestjs/testing';
import type { RelationshipTuple } from '@pintell/authz';
import {
  type OrganizationUsage,
  type VendorProfileInput,
  vendorProfileSchema,
} from '@pintell/contracts';
import type { Executor } from '@pintell/db';
import type { FastifyRequest } from 'fastify';
import { getLoggerToken } from 'nestjs-pino';
import { beforeEach, describe, expect, it } from 'vitest';

import type { Principal } from '../../common/auth/principal.js';
import { silentLog } from '../../common/logging/log-sink.js';
import { AuditService } from '../../infrastructure/audit/audit.service.js';
import { AUTHZ } from '../../infrastructure/authz/authz.tokens.js';
import { ClerkDirectory } from '../../infrastructure/clerk/clerk-directory.js';
import { JobsService } from '../../infrastructure/queue/jobs.service.js';
import { FakeClerkDirectory } from '../../testing/account-fakes.js';
import { RecordingAudit, STUB_DATABASE, stubTransaction } from '../member/testing/stubs.js';
import { OrganizationController } from './organization.controller.js';
import {
  OrganizationProfileRepository,
  type ProfileRow,
  type ProfileWrite,
} from './organization-profile.repository.js';
import { EvidenceRepository } from './evidence.repository.js';
import { OrganizationProfileService, toVendorProfile } from './organization-profile.service.js';
import { OrganizationUsageService } from './organization-usage.service.js';

const USD = (amount: number) => ({ amount, currency: 'USD' });

class FakeProfiles extends OrganizationProfileRepository {
  row: ProfileRow | null = null;
  readonly saves: ProfileWrite[] = [];

  constructor() {
    super(STUB_DATABASE);
  }

  override transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return stubTransaction(work);
  }

  override find(): Promise<ProfileRow | null> {
    return Promise.resolve(this.row);
  }

  override save(input: ProfileWrite): Promise<{ readonly created: boolean }> {
    const created = this.row?.capability === null;
    this.saves.push(input);
    this.row = {
      organizationId: input.organizationId,
      name: input.name,
      kind: input.kind,
      country: input.country,
      capability: input.capability,
      sectors: [...input.sectors],
      countries: [...input.countries],
      updatedAt: new Date('2026-09-24T09:00:00.000Z'),
    };
    return Promise.resolve({ created });
  }
}

const neverSaved: ProfileRow = {
  organizationId: 'org_1',
  name: 'Acme',
  kind: null,
  country: null,
  capability: null,
  sectors: null,
  countries: null,
  updatedAt: null,
};

const input: VendorProfileInput = {
  name: 'Acme Consulting',
  kind: 'firm',
  country: 'Uzbekistan',
  sectors: ['consulting'],
  countries: ['Uzbekistan'],
  capability: { scalars: { bid_security: USD(300_000) }, collections: {} },
};

const admin: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: 'org_1',
  organizationRole: 'admin',
};

describe('toVendorProfile', () => {
  it('presents a never-saved profile as undeclared, with the default kind', () => {
    const profile = toVendorProfile(neverSaved);
    expect(vendorProfileSchema.parse(profile)).toEqual(profile);
    expect(profile).toMatchObject({
      kind: 'firm',
      sectors: [],
      countries: [],
      capability: { scalars: {}, collections: {} },
      updatedAt: null,
    });
  });

  it('drops a sector the current vocabulary no longer has', () => {
    const profile = toVendorProfile({
      ...neverSaved,
      sectors: ['consulting', 'unknown', 'mining'],
    });
    expect(profile.sectors).toEqual(['consulting']);
  });
});

describe('OrganizationProfileService', () => {
  let profiles: FakeProfiles;
  let directory: FakeClerkDirectory;
  let audit: RecordingAudit;
  let tuples: RelationshipTuple[][];
  let queued: string[];
  let queueDown: boolean;
  let service: OrganizationProfileService;

  beforeEach(async () => {
    profiles = new FakeProfiles();
    profiles.row = neverSaved;
    directory = new FakeClerkDirectory();
    audit = new RecordingAudit();
    tuples = [];
    queued = [];
    queueDown = false;
    const moduleRef = await Test.createTestingModule({
      providers: [
        OrganizationProfileService,
        { provide: OrganizationProfileRepository, useValue: profiles },
        { provide: ClerkDirectory, useValue: directory },
        // No evidence stored: a profile naming none passes the save check.
        {
          provide: EvidenceRepository,
          useValue: { storedIds: () => Promise.resolve(new Set<string>()) },
        },
        { provide: AuditService, useValue: audit },
        {
          provide: JobsService,
          useValue: {
            enqueue: (queue: string, name: string, payload: object) => {
              if (queueDown) {
                return Promise.reject(new Error('redis is down'));
              }
              queued.push(`${queue}/${name}/${JSON.stringify(payload)}`);
              return Promise.resolve({ id: 'job', queue, deduplicated: false });
            },
          },
        },
        {
          provide: AUTHZ,
          useValue: {
            writeRelationships: (written: readonly RelationshipTuple[]) => {
              tuples.push([...written]);
              return Promise.resolve({ snapToken: 'snap' });
            },
          },
        },
        { provide: getLoggerToken(OrganizationProfileService.name), useValue: silentLog },
      ],
    }).compile();
    service = moduleRef.get(OrganizationProfileService);
  });

  it('refuses a caller whose organization is gone', async () => {
    profiles.row = null;
    await expect(service.get('org_1')).rejects.toMatchObject({
      code: 'organization_required',
      status: 403,
    });
  });

  it('first save: renames in Clerk, grants the profile to the organization, audits field names', async () => {
    const saved = await service.replace(admin, 'org_1', input, { ip: null, userAgent: null });
    expect(saved.capability.scalars).toEqual({ bid_security: USD(300_000) });
    expect(directory.renamed).toEqual([['org_1', 'Acme Consulting']]);
    expect(tuples).toEqual([
      [
        {
          entity: { type: 'vendor_profile', id: 'org_1' },
          relation: 'owner',
          subject: { type: 'organization', id: 'org_1' },
        },
      ],
    ]);
    expect(audit.entries[0]).toMatchObject({
      action: 'organization.profile_update',
      targetId: 'org_1',
      actorUserId: 'user_1',
      metadata: {
        changed: ['name', 'country', 'sectors', 'countries', 'capability'],
        firstSave: true,
      },
    });
    expect(JSON.stringify(audit.entries[0]?.metadata)).not.toContain('300000');
    expect(queued).toEqual([
      'maintenance/recompute-scores/{"organizationId":"org_1"}',
      'maintenance/screen-organizations/{"organizationId":"org_1"}',
    ]);
  });

  it('a later save keeps the Clerk name and the grant as they are', async () => {
    await service.replace(admin, 'org_1', input, { ip: null, userAgent: null });
    await service.replace(
      admin,
      'org_1',
      { ...input, countries: ['Uzbekistan', 'Tajikistan'] },
      { ip: null, userAgent: null },
    );
    expect(directory.renamed).toHaveLength(1);
    expect(tuples).toHaveLength(1);
    expect(audit.entries[1]?.metadata).toEqual({ changed: ['countries'], firstSave: false });
  });

  it('keeps a committed save when the recompute cannot be queued', async () => {
    queueDown = true;
    const saved = await service.replace(admin, 'org_1', input, { ip: null, userAgent: null });
    expect(saved.name).toBe('Acme Consulting');
    expect(profiles.saves).toHaveLength(1);
  });
});

describe('OrganizationController', () => {
  const usage: OrganizationUsage = {
    quota: {
      period: '2026-09',
      limit: null,
      used: 0,
      reserved: 0,
      remaining: null,
      resetsAt: '2026-10-01T00:00:00.000Z',
    },
    history: [],
    byMember: [],
  };
  const asked: string[] = [];
  let controller: OrganizationController;

  beforeEach(async () => {
    asked.length = 0;
    const moduleRef = await Test.createTestingModule({
      controllers: [OrganizationController],
      providers: [
        {
          provide: OrganizationProfileService,
          useValue: {
            get: (organizationId: string) => {
              asked.push(`get:${organizationId}`);
              return Promise.resolve(toVendorProfile({ ...neverSaved, organizationId }));
            },
            replace: (principal: Principal, organizationId: string, body: VendorProfileInput) => {
              asked.push(`replace:${organizationId}:${principal.userId}:${body.name}`);
              return Promise.resolve(toVendorProfile({ ...neverSaved, organizationId }));
            },
          },
        },
        {
          provide: OrganizationUsageService,
          useValue: {
            usage: (organizationId: string) => {
              asked.push(`usage:${organizationId}`);
              return Promise.resolve(usage);
            },
          },
        },
      ],
    }).compile();
    controller = moduleRef.get(OrganizationController);
  });

  const request: Pick<FastifyRequest, 'ip' | 'headers'> = {
    ip: '203.0.113.9',
    headers: { 'user-agent': 'vitest' },
  };

  it('always reads the session’s organization, never one from the client', async () => {
    await controller.profile(admin);
    await controller.updateProfile(admin, input, request as FastifyRequest);
    await controller.usage(admin);
    expect(asked).toEqual(['get:org_1', 'replace:org_1:user_1:Acme Consulting', 'usage:org_1']);
  });

  it('answers organization_required without an active organization', () => {
    expect(() => controller.profile({ ...admin, organizationId: null })).toThrow(
      expect.objectContaining({ code: 'organization_required', status: 403 }),
    );
  });
});
