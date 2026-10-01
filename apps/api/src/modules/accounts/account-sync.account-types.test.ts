import type { OrganizationOnboarding } from '@pintell/contracts';
import { noopAnalytics } from '@pintell/server-kit';
import { describe, expect, it, vi } from 'vitest';

import type { Principal } from '../../common/auth/principal.js';
import { silentLog } from '../../common/logging/log-sink.js';
import type {
  ClerkOrganizationSnapshot,
  ClerkUserSnapshot,
} from '../../infrastructure/clerk/clerk-directory.js';
import { FakeAccountMirror, FakeClerkDirectory } from '../../testing/account-fakes.js';
import { testConfig } from '../../testing/test-config.js';
import { AccountSyncService } from './account-sync.service.js';

const EXPERT: OrganizationOnboarding = {
  accountType: 'expert',
  kind: 'individual',
  country: 'Uzbekistan',
  consentedAt: '2026-09-29T08:00:00.000Z',
  consentVersion: '2026-09',
};

function person(id: string): ClerkUserSnapshot {
  return {
    id,
    email: `${id}@example.com`,
    emailVerified: true,
    phone: null,
    fullName: id,
    imageUrl: null,
    locale: 'uz',
  };
}

function organization(onboarding: OrganizationOnboarding | null): ClerkOrganizationSnapshot {
  return {
    id: 'org_1',
    name: 'Dilnoza Karimova',
    slug: null,
    createdByUserId: 'user_1',
    onboarding,
  };
}

function setup() {
  const directory = new FakeClerkDirectory();
  const mirror = new FakeAccountMirror();
  const relationships = {
    grantSuperAdmin: vi.fn(() => Promise.resolve()),
    revokeUser: vi.fn(() => Promise.resolve()),
    markUnconfirmed: vi.fn(() => Promise.resolve()),
    revokeOrganization: vi.fn(() => Promise.resolve()),
    setMembership: vi.fn(() => Promise.resolve()),
    removeMembership: vi.fn(() => Promise.resolve()),
  };
  const service = new AccountSyncService(
    directory,
    mirror,
    relationships,
    { runExclusive: async (_key, _ttl, work) => ({ status: 'done', value: await work() }) },
    {
      enqueue: () =>
        Promise.resolve({
          id: 'job',
          queue: 'notify',
          name: 'operator-new-organization',
          deduplicated: false,
        }),
    },
    noopAnalytics,
    testConfig(),
    silentLog,
    { has: () => Promise.resolve(false) },
  );
  for (const id of ['user_1', 'user_2']) {
    directory.users.set(id, person(id));
    directory.memberships.set(`org_1/${id}`, {
      organizationId: 'org_1',
      userId: id,
      role: 'admin',
    });
  }
  return { service, directory, mirror, relationships };
}

const principal: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: 'org_1',
  organizationRole: 'admin',
};

describe('AccountSyncService onboarding details', () => {
  it('copies the kind from Clerk’s metadata when the organization is first mirrored', async () => {
    const { service, directory, mirror } = setup();
    directory.organizations.set('org_1', organization(EXPERT));
    await service.reconcileOrganization('org_1');
    expect(mirror.details.get('org_1')).toEqual({ kind: 'individual', status: 'pending' });
  });

  it('fills a pending registration’s missing kind on the next request', async () => {
    const { service, directory, mirror } = setup();
    // Mirrored before onboarding finished; its `organization.updated` never came.
    directory.organizations.set('org_1', organization(null));
    await service.ensureSynced(principal);
    expect(mirror.details.get('org_1')?.kind).toBeNull();
    directory.organizations.set('org_1', organization(EXPERT));
    await service.ensureSynced(principal);
    expect(mirror.details.get('org_1')?.kind).toBe('individual');
  });

  it('never replaces a kind the profile editor already set', async () => {
    const { service, directory, mirror } = setup();
    directory.organizations.set('org_1', organization({ kind: 'firm', country: 'Uzbekistan' }));
    await service.reconcileOrganization('org_1');
    mirror.details.set('org_1', { kind: 'contractor', status: 'pending' });
    await service.reconcileOrganization('org_1');
    expect(mirror.details.get('org_1')?.kind).toBe('contractor');
  });

  it('costs no Clerk call for a confirmed organization that never declared a kind', async () => {
    const { service, directory, mirror } = setup();
    directory.organizations.set('org_1', organization(null));
    await service.ensureSynced(principal);
    mirror.details.set('org_1', { kind: null, status: 'confirmed' });
    const calls = directory.calls;
    await service.ensureSynced(principal);
    expect(directory.calls).toBe(calls);
  });
});

describe('AccountSyncService expert accounts', () => {
  it('admits the person who created the expert account', async () => {
    const { service, directory, mirror, relationships } = setup();
    directory.organizations.set('org_1', organization(EXPERT));
    await service.reconcileMembership('org_1', 'user_1');
    expect(mirror.members.has('org_1/user_1')).toBe(true);
    expect(relationships.setMembership).toHaveBeenCalledWith('org_1', 'user_1', 'admin');
    expect(directory.removedMemberships).toEqual([]);
  });

  it('refuses anyone else: no access, and the membership is ended in Clerk', async () => {
    const { service, directory, mirror, relationships } = setup();
    directory.organizations.set('org_1', organization(EXPERT));
    await service.reconcileMembership('org_1', 'user_1');
    await service.reconcileMembership('org_1', 'user_2');
    expect(mirror.members.has('org_1/user_2')).toBe(false);
    expect(relationships.setMembership).not.toHaveBeenCalledWith('org_1', 'user_2', 'admin');
    expect(relationships.removeMembership).toHaveBeenCalledWith('org_1', 'user_2');
    expect(directory.removedMemberships).toEqual(['org_1/user_2']);
  });

  it('lets a company add as many members as Clerk allows', async () => {
    const { service, directory, mirror } = setup();
    directory.organizations.set('org_1', organization({ kind: 'firm', country: 'Uzbekistan' }));
    await service.reconcileMembership('org_1', 'user_1');
    await service.reconcileMembership('org_1', 'user_2');
    expect(mirror.members.has('org_1/user_2')).toBe(true);
    expect(directory.removedMemberships).toEqual([]);
  });
});
