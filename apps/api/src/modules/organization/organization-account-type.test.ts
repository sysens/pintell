import { Test } from '@nestjs/testing';
import type {
  OrganizationKind,
  OrganizationOnboarding,
  VendorProfileInput,
} from '@pintell/contracts';
import type { Executor } from '@pintell/db';
import { getLoggerToken } from 'nestjs-pino';
import { describe, expect, it } from 'vitest';

import type { Principal } from '../../common/auth/principal.js';
import { silentLog } from '../../common/logging/log-sink.js';
import { AuditService } from '../../infrastructure/audit/audit.service.js';
import { AUTHZ } from '../../infrastructure/authz/authz.tokens.js';
import { ClerkDirectory } from '../../infrastructure/clerk/clerk-directory.js';
import { JobsService } from '../../infrastructure/queue/jobs.service.js';
import { FakeClerkDirectory } from '../../testing/account-fakes.js';
import { RecordingAudit, STUB_DATABASE, stubTransaction } from '../member/testing/stubs.js';
import {
  OrganizationProfileRepository,
  type ProfileRow,
  type ProfileWrite,
} from './organization-profile.repository.js';
import { EvidenceRepository } from './evidence.repository.js';
import {
  assertKindFitsAccountType,
  OrganizationProfileService,
} from './organization-profile.service.js';

class OneProfile extends OrganizationProfileRepository {
  readonly saves: ProfileWrite[] = [];

  constructor(private row: ProfileRow) {
    super(STUB_DATABASE);
  }

  override transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return stubTransaction(work);
  }

  override find(): Promise<ProfileRow | null> {
    return Promise.resolve(this.row);
  }

  override save(input: ProfileWrite): Promise<{ readonly created: boolean }> {
    this.saves.push(input);
    this.row = { ...this.row, kind: input.kind, updatedAt: new Date('2026-09-29T09:00:00Z') };
    return Promise.resolve({ created: false });
  }
}

async function service(
  kind: OrganizationKind | null,
  clerkOnboarding: OrganizationOnboarding | null = null,
) {
  const directory = new FakeClerkDirectory();
  directory.organizations.set('org_1', {
    id: 'org_1',
    name: 'Dilnoza Karimova',
    slug: null,
    createdByUserId: 'user_1',
    onboarding: clerkOnboarding,
  });
  const profiles = new OneProfile({
    organizationId: 'org_1',
    name: 'Dilnoza Karimova',
    kind,
    country: 'Uzbekistan',
    capability: { scalars: {}, collections: {} },
    sectors: [],
    countries: [],
    updatedAt: null,
  });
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
      { provide: AuditService, useValue: new RecordingAudit() },
      {
        provide: JobsService,
        useValue: { enqueue: () => Promise.resolve({ id: 'job', deduplicated: false }) },
      },
      {
        provide: AUTHZ,
        useValue: { writeRelationships: () => Promise.resolve({ snapToken: 'snap' }) },
      },
      { provide: getLoggerToken(OrganizationProfileService.name), useValue: silentLog },
    ],
  }).compile();
  return { instance: moduleRef.get(OrganizationProfileService), profiles };
}

const admin: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: 'org_1',
  organizationRole: 'admin',
};

function input(kind: OrganizationKind): VendorProfileInput {
  return {
    name: 'Dilnoza Karimova',
    kind,
    country: 'Uzbekistan',
    sectors: [],
    countries: [],
    capability: { scalars: { academic_degree_level: 2 }, collections: { languages: [] } },
  };
}

const client = { ip: null, userAgent: null };

describe('assertKindFitsAccountType', () => {
  it('lets a company be a firm or a contractor, and an expert an individual', () => {
    expect(() => {
      assertKindFitsAccountType('company', 'contractor');
      assertKindFitsAccountType('company', 'firm');
      assertKindFitsAccountType('expert', 'individual');
    }).not.toThrow();
  });

  it('never turns a company into an expert or an expert into a company', () => {
    expect(() => {
      assertKindFitsAccountType('company', 'individual');
    }).toThrow(expect.objectContaining({ code: 'invalid', status: 400 }));
    expect(() => {
      assertKindFitsAccountType('expert', 'contractor');
    }).toThrow(expect.objectContaining({ code: 'invalid' }));
  });
});

describe('OrganizationProfileService account type', () => {
  it('saves an expert profile that stays individual', async () => {
    const { instance, profiles } = await service('individual');
    const saved = await instance.replace(admin, 'org_1', input('individual'), client);
    expect(saved.kind).toBe('individual');
    expect(profiles.saves[0]?.capability.scalars).toEqual({ academic_degree_level: 2 });
  });

  it('refuses to save an expert as a firm, writing nothing', async () => {
    const { instance, profiles } = await service('individual');
    await expect(instance.replace(admin, 'org_1', input('firm'), client)).rejects.toMatchObject({
      code: 'invalid',
      fields: [{ path: 'kind', code: 'account_type' }],
    });
    expect(profiles.saves).toHaveLength(0);
  });

  it('refuses to save a company as an individual consultant', async () => {
    const { instance } = await service('contractor');
    await expect(
      instance.replace(admin, 'org_1', input('individual'), client),
    ).rejects.toMatchObject({ code: 'invalid' });
  });

  it('reads an undeclared kind’s account type from the Clerk registration', async () => {
    const expert = await service(null, {
      accountType: 'expert',
      kind: 'individual',
      country: 'Uzbekistan',
    });
    await expect(
      expert.instance.replace(admin, 'org_1', input('individual'), client),
    ).resolves.toMatchObject({ kind: 'individual' });
    const unregistered = await service(null);
    await expect(
      unregistered.instance.replace(admin, 'org_1', input('individual'), client),
    ).rejects.toMatchObject({ code: 'invalid' });
  });
});
