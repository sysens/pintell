import { PLATFORM_ID } from '@pintell/authz';
import type { ConsoleUser } from '@pintell/contracts';
import { describe, expect, it, vi } from 'vitest';

import { AppError, serviceUnavailable } from '../../../common/errors/app-error.js';
import {
  actor,
  AuditRecorder,
  FakePermifyOutage,
  FakeTransactions,
  NOW,
} from '../testing/console-fakes.js';
import { type ExclusiveRunner, ConsoleUserAdminService } from './console-user-admin.service.js';
import type { ConsoleUserRow } from './console-users.repository.js';

const ME = actor.userId;

function row(id: string, overrides: Partial<ConsoleUserRow> = {}): ConsoleUserRow {
  return {
    id,
    email: `${id}@pintell.uz`,
    fullName: null,
    imageUrl: null,
    lastSeenAt: null,
    deactivatedAt: null,
    superAdminRevokedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function setup(
  options: { superAdmins?: string[]; rows?: ConsoleUserRow[]; lockBusy?: boolean } = {},
) {
  const rows = new Map((options.rows ?? [row('user_ops')]).map((user) => [user.id, user]));
  const admins = new Set(options.superAdmins ?? [ME]);
  const transactions = new FakeTransactions();
  const leftRoles: string[] = [];
  const store = {
    transaction: transactions.run,
    find: (id: string) => Promise.resolve(rows.get(id) ?? null),
    setDeactivated: (id: string, at: Date | null) => {
      const user = rows.get(id);
      if (user !== undefined) {
        rows.set(id, { ...user, deactivatedAt: at });
      }
      return Promise.resolve();
    },
    setSuperAdminRevoked: (id: string, at: Date | null) => {
      const user = rows.get(id);
      if (user !== undefined) {
        rows.set(id, { ...user, superAdminRevokedAt: at });
      }
      return Promise.resolve();
    },
    leaveRoles: (id: string) => {
      leftRoles.push(id);
      return Promise.resolve(['role_review']);
    },
  };
  const writeRelationships = vi.fn(() => Promise.resolve({ snapToken: 's' }));
  const deleteRelationships = vi.fn(() => Promise.resolve({ snapToken: 's' }));
  const authz = {
    writeRelationships,
    deleteRelationships,
    lookupSubjectIds: () => Promise.resolve({ ids: [...admins], continuousToken: null }),
  };
  const clearDecisions = vi.fn();
  const locks: ExclusiveRunner = {
    runExclusive: async (_key, _ttl, work) =>
      options.lockBusy === true ? { status: 'busy' } : { status: 'done', value: await work() },
  };
  const bans = { ban: vi.fn(() => Promise.resolve()), unban: vi.fn(() => Promise.resolve()) };
  const detail = (id: string): Promise<ConsoleUser> =>
    Promise.resolve({
      id,
      email: null,
      fullName: null,
      imageUrl: null,
      isSuperAdmin: admins.has(id),
      roles: [],
      modules: [],
      lastSignInAt: null,
      deactivatedAt: rows.get(id)?.deactivatedAt?.toISOString() ?? null,
      createdAt: NOW.toISOString(),
    });
  const audit = new AuditRecorder();
  const service = new ConsoleUserAdminService(
    store,
    { detail },
    audit,
    authz,
    { clearDecisions },
    locks,
    bans,
  );
  return { service, audit, rows, admins, leftRoles, authz, bans, clearDecisions };
}

async function refusal(promise: Promise<object>): Promise<AppError> {
  const error = await promise.then(
    () => null,
    (caught: Error) => caught,
  );
  expect(error).toBeInstanceOf(AppError);
  return error instanceof AppError ? error : new AppError('internal_error', 500);
}

describe('super-admin from the console', () => {
  it('grants it in Permify, clears a revocation and audits the grant', async () => {
    const { service, audit, authz, rows, clearDecisions } = setup({
      rows: [row('user_ops', { superAdminRevokedAt: NOW })],
    });
    await service.grantSuperAdmin('user_ops', actor);
    expect(authz.writeRelationships).toHaveBeenCalledWith([
      {
        entity: { type: 'platform', id: PLATFORM_ID },
        relation: 'super_admin',
        subject: { type: 'user', id: 'user_ops' },
      },
    ]);
    expect(rows.get('user_ops')?.superAdminRevokedAt).toBeNull();
    expect(audit.actions()).toEqual(['console_user.super_admin_grant']);
    expect(clearDecisions).toHaveBeenCalledOnce();
  });

  it('refuses to grant it to a deactivated account', async () => {
    const { service } = setup({ rows: [row('user_ops', { deactivatedAt: NOW })] });
    expect((await refusal(service.grantSuperAdmin('user_ops', actor))).code).toBe('conflict');
  });

  it('revokes it and records the revocation, so the bootstrap list does not re-grant it', async () => {
    const { service, audit, authz, rows } = setup({ superAdmins: [ME, 'user_ops'] });
    await service.revokeSuperAdmin('user_ops', actor, NOW);
    expect(authz.deleteRelationships).toHaveBeenCalledWith({
      entity: { type: 'platform', ids: [PLATFORM_ID] },
      relation: 'super_admin',
      subject: { type: 'user', ids: ['user_ops'] },
    });
    expect(rows.get('user_ops')?.superAdminRevokedAt).toEqual(NOW);
    expect(audit.actions()).toEqual(['console_user.super_admin_revoke']);
  });

  it('never lets an operator revoke their own super-admin', async () => {
    const { service, authz } = setup({ rows: [row(ME)], superAdmins: [ME, 'user_ops'] });
    expect((await refusal(service.revokeSuperAdmin(ME, actor))).code).toBe('self_access_locked');
    expect(authz.deleteRelationships).not.toHaveBeenCalled();
  });

  it('never removes the last super-admin', async () => {
    const { service, authz } = setup({ superAdmins: ['user_ops'] });
    const error = await refusal(service.revokeSuperAdmin('user_ops', actor));
    expect(error).toMatchObject({ code: 'conflict', status: 409 });
    expect(authz.deleteRelationships).not.toHaveBeenCalled();
  });

  it('is a no-op for someone who is not a super-admin', async () => {
    const { service, audit, authz } = setup();
    await service.revokeSuperAdmin('user_ops', actor);
    expect(audit.entries).toEqual([]);
    expect(authz.deleteRelationships).not.toHaveBeenCalled();
  });

  it('answers 409 while another access change holds the lock', async () => {
    const { service } = setup({ superAdmins: [ME, 'user_ops'], lockBusy: true });
    expect((await refusal(service.revokeSuperAdmin('user_ops', actor))).status).toBe(409);
  });
});

describe('deactivation', () => {
  it('bans in Clerk, ends role memberships and super-admin, and audits what was removed', async () => {
    const { service, audit, authz, bans, rows, leftRoles } = setup({
      superAdmins: [ME, 'user_ops'],
    });
    await service.deactivate('user_ops', actor, NOW);
    expect(leftRoles).toEqual(['user_ops']);
    expect(rows.get('user_ops')).toMatchObject({ deactivatedAt: NOW, superAdminRevokedAt: NOW });
    expect(audit.entries[0]).toMatchObject({
      action: 'console_user.deactivate',
      targetType: 'console_user',
      metadata: { roles: ['role_review'], superAdmin: true },
    });
    expect(authz.deleteRelationships).toHaveBeenCalledTimes(2);
    expect(bans.ban).toHaveBeenCalledWith('user_ops');
  });

  it('refuses to deactivate the caller or the last super-admin', async () => {
    const own = setup({ rows: [row(ME)] });
    expect((await refusal(own.service.deactivate(ME, actor))).code).toBe('self_access_locked');
    const last = setup({ superAdmins: ['user_ops'] });
    expect((await refusal(last.service.deactivate('user_ops', actor))).code).toBe('conflict');
    expect(last.bans.ban).not.toHaveBeenCalled();
  });

  it('keeps the committed change when Clerk fails, and the retry finishes without re-auditing', async () => {
    const { service, audit, bans } = setup();
    bans.ban.mockImplementationOnce(() =>
      Promise.reject(serviceUnavailable(new Error('clerk down'))),
    );
    const error = await refusal(service.deactivate('user_ops', actor, NOW));
    expect(error).toMatchObject({ code: 'service_unavailable', status: 503 });
    await service.deactivate('user_ops', actor, NOW);
    expect(audit.actions()).toEqual(['console_user.deactivate']);
    expect(bans.ban).toHaveBeenCalledTimes(2);
  });

  it('answers 503 when Permify fails after the commit', async () => {
    const { service, authz } = setup();
    authz.deleteRelationships.mockImplementationOnce(() =>
      Promise.reject(new FakePermifyOutage('delete failed')),
    );
    expect((await refusal(service.deactivate('user_ops', actor, NOW))).status).toBe(503);
  });

  it('reactivates: lifts the ban and audits once, without giving roles back', async () => {
    const { service, audit, bans, rows, authz } = setup({
      rows: [row('user_ops', { deactivatedAt: NOW })],
    });
    await service.reactivate('user_ops', actor);
    await service.reactivate('user_ops', actor);
    expect(rows.get('user_ops')?.deactivatedAt).toBeNull();
    expect(audit.actions()).toEqual(['console_user.reactivate']);
    expect(bans.unban).toHaveBeenCalledTimes(2);
    expect(authz.writeRelationships).not.toHaveBeenCalled();
  });

  it('is 404 for someone the mirror does not know', async () => {
    const { service } = setup({ rows: [] });
    expect((await refusal(service.reactivate('user_ghost', actor))).code).toBe('not_found');
  });
});
