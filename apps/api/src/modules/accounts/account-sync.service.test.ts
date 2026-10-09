import { noopAnalytics } from '@pintell/server-kit';
import { describe, expect, it, vi } from 'vitest';

import type { Principal } from '../../common/auth/principal.js';
import { AppError } from '../../common/errors/app-error.js';
import { silentLog } from '../../common/logging/log-sink.js';
import type { ClerkUserSnapshot } from '../../infrastructure/clerk/clerk-directory.js';
import { FakeAccountMirror, FakeClerkDirectory } from '../../testing/account-fakes.js';
import { testConfig } from '../../testing/test-config.js';
import {
  AccountSyncService,
  type ExclusiveRunner,
  type JobProducer,
  LAZY_SYNC_WAIT_MS,
} from './account-sync.service.js';

const user: ClerkUserSnapshot = {
  id: 'user_1',
  email: 'OPS@pintell.uz',
  emailVerified: true,
  phone: null,
  fullName: 'Dilnoza Karimova',
  imageUrl: null,
  locale: 'uz',
};

function setup(options: { lockBusy?: boolean; revoked?: readonly string[] } = {}) {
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
  const enqueue = vi.fn(() =>
    Promise.resolve({
      id: 'job_1',
      queue: 'notify',
      name: 'operator-new-organization',
      deduplicated: false,
    } as const),
  );
  const jobs: JobProducer = { enqueue };
  const locks: ExclusiveRunner = {
    runExclusive: async (_key, _ttl, work) =>
      options.lockBusy === true ? { status: 'busy' } : { status: 'done', value: await work() },
  };
  const analytics = { ...noopAnalytics, capture: vi.fn() };
  const service = new AccountSyncService(
    directory,
    mirror,
    relationships,
    locks,
    jobs,
    analytics,
    testConfig(),
    silentLog,
    { has: (userId) => Promise.resolve(options.revoked?.includes(userId) === true) },
  );
  return { service, directory, mirror, relationships, enqueue, analytics };
}

describe('AccountSyncService users', () => {
  it('mirrors the user and grants super-admin to a verified bootstrap address', async () => {
    const { service, directory, mirror, relationships } = setup();
    directory.users.set('user_1', user);
    await service.reconcileUser('user_1');
    expect(mirror.users.get('user_1')?.value.fullName).toBe('Dilnoza Karimova');
    expect(relationships.grantSuperAdmin).toHaveBeenCalledWith('user_1');
  });

  it('does not grant super-admin again once an operator revoked it in the console', async () => {
    const { service, directory, mirror, relationships } = setup({ revoked: ['user_1'] });
    directory.users.set('user_1', user);
    await service.reconcileUser('user_1');
    expect(mirror.users.has('user_1')).toBe(true);
    expect(relationships.grantSuperAdmin).not.toHaveBeenCalled();
  });

  it('does not grant super-admin before Clerk has verified the address', async () => {
    const { service, directory, relationships } = setup();
    directory.users.set('user_1', { ...user, emailVerified: false });
    await service.reconcileUser('user_1');
    expect(relationships.grantSuperAdmin).not.toHaveBeenCalled();
  });

  it('tombstones a user Clerk no longer has, and never revives it', async () => {
    const { service, directory, mirror, relationships } = setup();
    directory.users.set('user_1', user);
    await service.reconcileUser('user_1');
    await service.removeUser('user_1');
    expect(mirror.users.get('user_1')).toMatchObject({ deleted: true, value: { email: null } });
    expect(relationships.revokeUser).toHaveBeenCalledWith('user_1');
    // A late `user.updated` for the deleted user: Clerk answers 404 → stays deleted.
    directory.users.delete('user_1');
    await service.reconcileUser('user_1');
    expect(mirror.users.get('user_1')?.deleted).toBe(true);
  });
});

describe('AccountSyncService organizations', () => {
  const organization = {
    id: 'org_1',
    name: 'Acme LLC',
    slug: 'acme',
    createdByUserId: 'user_1',
    onboarding: null,
  };

  it('registers a new organization as unconfirmed and queues the operator notice once', async () => {
    const { service, directory, relationships, enqueue, analytics } = setup();
    directory.organizations.set('org_1', organization);
    await service.reconcileOrganization('org_1');
    directory.organizations.set('org_1', { ...organization, name: 'Acme Group LLC' });
    await service.reconcileOrganization('org_1');

    expect(relationships.markUnconfirmed).toHaveBeenCalledOnce();
    expect(enqueue).toHaveBeenCalledOnce();
    expect(enqueue).toHaveBeenCalledWith(
      'notify',
      'operator-new-organization',
      { organizationId: 'org_1' },
      { delayMs: 30_000 },
    );
    expect(analytics.capture).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'organization_registered', organizationId: 'org_1' }),
    );
  });

  it('rolls the registration back when a side effect fails, so the retry notifies', async () => {
    const { service, directory, mirror, enqueue } = setup();
    directory.organizations.set('org_1', organization);
    enqueue.mockRejectedValueOnce(new AppError('task_dispatch_failed', 503));
    await expect(service.reconcileOrganization('org_1')).rejects.toBeInstanceOf(AppError);
    expect(mirror.organizations.has('org_1')).toBe(false);
    await service.reconcileOrganization('org_1');
    expect(enqueue).toHaveBeenCalledTimes(2);
    expect(mirror.organizations.get('org_1')?.deleted).toBe(false);
  });

  it('keeps a deleted organization deleted when an older update arrives late', async () => {
    const { service, directory, mirror, relationships } = setup();
    directory.organizations.set('org_1', organization);
    await service.reconcileOrganization('org_1');
    directory.organizations.delete('org_1');
    await service.removeOrganization('org_1');
    await service.reconcileOrganization('org_1');
    expect(mirror.organizations.get('org_1')?.deleted).toBe(true);
    expect(relationships.revokeOrganization).toHaveBeenCalledWith('org_1');
  });
});

describe('AccountSyncService memberships', () => {
  it('converges when the membership event overtakes the user and organization events', async () => {
    const { service, directory, mirror, relationships } = setup();
    directory.users.set('user_1', user);
    directory.organizations.set('org_1', {
      id: 'org_1',
      name: 'Acme',
      slug: null,
      createdByUserId: null,
      onboarding: null,
    });
    directory.memberships.set('org_1/user_1', {
      organizationId: 'org_1',
      userId: 'user_1',
      role: 'admin',
    });
    await service.reconcileMembership('org_1', 'user_1');
    expect(mirror.users.has('user_1')).toBe(true);
    expect(mirror.organizations.has('org_1')).toBe(true);
    expect(mirror.members.get('org_1/user_1')?.role).toBe('admin');
    expect(relationships.setMembership).toHaveBeenCalledWith('org_1', 'user_1', 'admin');
  });

  it('removes a membership Clerk no longer has, whatever the event said', async () => {
    const { service, mirror, relationships } = setup();
    mirror.members.set('org_1/user_1', {
      organizationId: 'org_1',
      userId: 'user_1',
      role: 'member',
    });
    await service.reconcileMembership('org_1', 'user_1');
    expect(mirror.members.has('org_1/user_1')).toBe(false);
    expect(relationships.removeMembership).toHaveBeenCalledWith('org_1', 'user_1');
  });
});

describe('AccountSyncService concurrency and lazy sync', () => {
  const principal: Principal = {
    userId: 'user_1',
    sessionId: 'sess_1',
    organizationId: null,
    organizationRole: null,
  };

  it('asks Svix to redeliver while another replica holds the entity', async () => {
    const { service } = setup({ lockBusy: true });
    await expect(service.reconcileUser('user_1')).rejects.toMatchObject({
      code: 'conflict',
      status: 409,
    });
    await expect(service.reconcileUser('user_1', 'lazy')).resolves.toBeUndefined();
  });

  it('waits for the webhook that holds a new user, then answers 503 rather than 401', async () => {
    vi.useFakeTimers();
    try {
      const { service, mirror } = setup({ lockBusy: true });
      const settled = service.ensureSynced(principal);
      await vi.advanceTimersByTimeAsync(500);
      // The `user.created` webhook writes the row while the request waits.
      await mirror.upsertUser(user);
      await vi.advanceTimersByTimeAsync(250);
      await expect(settled).resolves.toBeUndefined();

      const late = setup({ lockBusy: true });
      const refused = expect(late.service.ensureSynced(principal)).rejects.toMatchObject({
        code: 'service_unavailable',
        status: 503,
        retryAfterSeconds: 2,
      });
      await vi.advanceTimersByTimeAsync(LAZY_SYNC_WAIT_MS);
      await refused;
    } finally {
      vi.useRealTimers();
    }
  });

  it('fills a missing user on the first request and costs no Clerk call afterwards', async () => {
    const { service, directory, mirror } = setup();
    directory.users.set('user_1', user);
    await service.ensureSynced(principal);
    expect(mirror.users.has('user_1')).toBe(true);
    const callsAfterFirst = directory.calls;
    await service.ensureSynced(principal);
    expect(directory.calls).toBe(callsAfterFirst);
  });
});
