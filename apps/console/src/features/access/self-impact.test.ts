import type { ConsoleModule, ConsoleRole } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { NO_SELF_IMPACT, selfImpact, type OperatorRoles } from './self-impact';

function role(id: string, modules: ConsoleModule[]): ConsoleRole {
  return {
    id,
    name: id,
    description: null,
    modules,
    memberCount: 1,
    createdAt: '2026-09-01T08:00:00.000Z',
    updatedAt: '2026-09-01T08:00:00.000Z',
  };
}

const ROLES = [
  role('ops', ['dashboard', 'queues', 'system']),
  role('vendors', ['organizations', 'dashboard']),
  role('content', ['experts', 'notices']),
];

const ME: OperatorRoles = { userId: 'user_me', roleIds: ['ops', 'vendors'] };

describe('selfImpact', () => {
  it('ignores changes to other people', () => {
    expect(
      selfImpact(ME, ROLES, { kind: 'removeMember', roleId: 'ops', userId: 'user_other' }),
    ).toBe(NO_SELF_IMPACT);
    expect(
      selfImpact(ME, ROLES, {
        kind: 'setRoles',
        userId: 'user_other',
        before: ['ops'],
        after: [],
      }),
    ).toBe(NO_SELF_IMPACT);
  });

  it('lists the sections lost when the operator leaves a role, minus those another role keeps', () => {
    expect(
      selfImpact(ME, ROLES, { kind: 'removeMember', roleId: 'ops', userId: 'user_me' }),
    ).toEqual({ affectsSelf: true, lostModules: ['queues', 'system'] });
  });

  it('treats a member row as proof of membership when the operator’s roles are not loaded', () => {
    const unknown: OperatorRoles = { userId: 'user_me', roleIds: [] };
    expect(
      selfImpact(unknown, ROLES, { kind: 'removeMember', roleId: 'vendors', userId: 'user_me' }),
    ).toEqual({ affectsSelf: true, lostModules: ['dashboard', 'organizations'] });
  });

  it('flags deleting a role the operator holds, and only that', () => {
    expect(selfImpact(ME, ROLES, { kind: 'deleteRole', roleId: 'vendors' })).toEqual({
      affectsSelf: true,
      lostModules: ['organizations'],
    });
    expect(selfImpact(ME, ROLES, { kind: 'deleteRole', roleId: 'content' })).toBe(NO_SELF_IMPACT);
  });

  it('flags removing sections from a held role; adding sections is harmless', () => {
    expect(
      selfImpact(ME, ROLES, {
        kind: 'updateModules',
        roleId: 'ops',
        modules: ['dashboard', 'queues', 'system', 'audit'],
      }),
    ).toBe(NO_SELF_IMPACT);
    expect(
      selfImpact(ME, ROLES, { kind: 'updateModules', roleId: 'ops', modules: ['queues'] }),
    ).toEqual({ affectsSelf: true, lostModules: ['system'] });
    expect(selfImpact(ME, ROLES, { kind: 'updateModules', roleId: 'content', modules: [] })).toBe(
      NO_SELF_IMPACT,
    );
  });

  it('still asks when the operator gives up a role whose sections another role grants', () => {
    const covered = [...ROLES, role('dash', ['dashboard'])];
    const me: OperatorRoles = { userId: 'user_me', roleIds: ['vendors', 'dash'] };
    expect(selfImpact(me, covered, { kind: 'deleteRole', roleId: 'dash' })).toEqual({
      affectsSelf: true,
      lostModules: [],
    });
  });

  it('compares the operator’s own row before and after in “Manage roles”', () => {
    expect(
      selfImpact(ME, ROLES, {
        kind: 'setRoles',
        userId: 'user_me',
        before: ['ops', 'vendors'],
        after: ['vendors', 'content'],
      }),
    ).toEqual({ affectsSelf: true, lostModules: ['queues', 'system'] });
    expect(
      selfImpact(ME, ROLES, {
        kind: 'setRoles',
        userId: 'user_me',
        before: ['ops'],
        after: ['ops', 'content'],
      }),
    ).toBe(NO_SELF_IMPACT);
  });
});
