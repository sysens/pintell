import type { EntityType, RelationshipFilter, RelationshipTuple } from '@pintell/authz';
import { CONSOLE_MODULES, type ConsoleModule } from '@pintell/contracts';
import { describe, expect, it, vi } from 'vitest';

import {
  actor,
  AuditRecorder,
  FakePermifyOutage,
  FakeTransactions,
} from '../testing/console-fakes.js';
import { planRoleGrants } from './role-grants.js';
import type { RoleRow } from './roles.repository.js';
import { type RoleStore, RolesService } from './roles.service.js';

const ROLE_ID = '6f1c2d3e-4a5b-4c6d-8e7f-0a1b2c3d4e5f';

function uniqueViolation(): Error {
  return Object.assign(new Error('duplicate key value violates unique constraint'), {
    code: '23505',
  });
}

function setup(options: { permifyFails?: boolean } = {}) {
  const roles = new Map<string, RoleRow>();
  const members = new Set<string>();
  const transactions = new FakeTransactions();
  const store: RoleStore = {
    transaction: transactions.run,
    list: () => Promise.resolve([...roles.values()]),
    find: (id) => Promise.resolve(roles.get(id) ?? null),
    findByName: (name) =>
      Promise.resolve([...roles.values()].find((row) => row.name === name) ?? null),
    insert: (role) => {
      if ([...roles.values()].some((row) => row.name === role.name)) {
        return Promise.reject(uniqueViolation());
      }
      const at = new Date('2026-09-24T10:00:00Z');
      roles.set(ROLE_ID, {
        id: ROLE_ID,
        ...role,
        modules: [...role.modules],
        memberCount: 0,
        createdAt: at,
        updatedAt: at,
      });
      return Promise.resolve(ROLE_ID);
    },
    update: (id, role) => {
      const row = roles.get(id);
      if (row !== undefined) {
        roles.set(id, { ...row, ...role, modules: [...role.modules] });
      }
      return Promise.resolve();
    },
    delete: (id) => Promise.resolve(roles.delete(id)),
    userExists: (userId) => Promise.resolve(userId !== 'user_ghost'),
    addMember: (roleId, userId) => {
      const key = `${roleId}/${userId}`;
      const added = !members.has(key);
      members.add(key);
      return Promise.resolve(added);
    },
    removeMember: (roleId, userId) => Promise.resolve(members.delete(`${roleId}/${userId}`)),
  };
  const written: RelationshipTuple[][] = [];
  const deleted: RelationshipFilter<EntityType>[] = [];
  const authz = {
    writeRelationships: vi.fn((tuples: readonly RelationshipTuple[]) => {
      if (options.permifyFails === true) {
        return Promise.reject(new FakePermifyOutage('unavailable'));
      }
      written.push([...tuples]);
      return Promise.resolve({ snapToken: 's' });
    }),
    deleteRelationships: vi.fn((filter: RelationshipFilter<EntityType>) => {
      deleted.push(filter);
      return Promise.resolve({ snapToken: 's' });
    }),
  };
  const audit = new AuditRecorder();
  const clearDecisions = vi.fn();
  const service = new RolesService(store, audit, authz, { clearDecisions });
  return { service, roles, members, written, deleted, audit, authz, clearDecisions };
}

function grantedModules(tuples: readonly RelationshipTuple[]): string[] {
  return tuples.map((tuple) => tuple.entity.id);
}

describe('planRoleGrants', () => {
  it('reports the diff and reconciles the complete set', () => {
    const plan = planRoleGrants(['dashboard', 'experts'], ['experts', 'review']);
    expect(plan.added).toEqual(['review']);
    expect(plan.removed).toEqual(['dashboard']);
    expect(plan.grant).toEqual(['experts', 'review']);
    expect(plan.revoke).toEqual(
      CONSOLE_MODULES.filter(
        (module: ConsoleModule) => module !== 'experts' && module !== 'review',
      ),
    );
  });
});

describe('RolesService', () => {
  it('creates the role, audits it and writes one grant tuple per module', async () => {
    const { service, written, deleted, audit, clearDecisions } = setup();
    const role = await service.create(
      { name: 'Reviewers', description: null, modules: ['review', 'explorer'] },
      actor,
    );
    expect(role).toMatchObject({ id: ROLE_ID, name: 'Reviewers', modules: ['review', 'explorer'] });
    expect(audit.actions()).toEqual(['console_role.create']);
    // In CONSOLE_MODULES order, whatever order the body listed them in.
    expect(written[0]).toEqual([
      {
        entity: { type: 'console_module', id: 'review' },
        relation: 'granted',
        subject: { type: 'console_role', id: ROLE_ID, relation: 'member' },
      },
      {
        entity: { type: 'console_module', id: 'explorer' },
        relation: 'granted',
        subject: { type: 'console_role', id: ROLE_ID, relation: 'member' },
      },
    ]);
    // Every other module is revoked in one filtered delete, never an unfiltered one.
    expect(deleted[0]).toMatchObject({
      entity: { type: 'console_module' },
      relation: 'granted',
      subject: { type: 'console_role', ids: [ROLE_ID], relation: 'member' },
    });
    expect(deleted[0]?.entity.ids).toHaveLength(CONSOLE_MODULES.length - 2);
    expect(clearDecisions).toHaveBeenCalled();
  });

  it('treats an identical create as a retry: reconciles, no second row or audit', async () => {
    const { service, written, audit } = setup();
    const body = { name: 'Reviewers', description: null, modules: ['review' as const] };
    await service.create(body, actor);
    await service.create(body, actor);
    expect(audit.actions()).toEqual(['console_role.create']);
    expect(written).toHaveLength(2);
    await expect(service.create({ ...body, modules: ['experts'] }, actor)).rejects.toMatchObject({
      code: 'conflict',
      status: 409,
    });
  });

  it('diffs modules on update and audits what was added and removed', async () => {
    const { service, written, deleted, audit } = setup();
    await service.create(
      { name: 'Ops', description: null, modules: ['dashboard', 'queues'] },
      actor,
    );
    await service.update(ROLE_ID, { modules: ['queues', 'system'] }, actor);
    expect(audit.entries[1]?.metadata).toMatchObject({
      modulesAdded: ['system'],
      modulesRemoved: ['dashboard'],
    });
    expect(grantedModules(written[1] ?? [])).toEqual(['queues', 'system']);
    expect(deleted[1]?.entity.ids).toContain('dashboard');
    expect(deleted[1]?.entity.ids).not.toContain('system');
  });

  it('repairs Permify on a repeated update although the row already matches', async () => {
    const { service, audit, authz } = setup();
    await service.create({ name: 'Ops', description: null, modules: ['queues'] }, actor);
    await service.update(ROLE_ID, { modules: ['queues'] }, actor);
    expect(audit.actions()).toEqual(['console_role.create']);
    expect(authz.writeRelationships).toHaveBeenCalledTimes(2);
  });

  it('answers 503 when the grant cannot be written, keeping the committed row', async () => {
    const { service, roles } = setup({ permifyFails: true });
    await expect(
      service.create({ name: 'Ops', description: null, modules: ['queues'] }, actor),
    ).rejects.toMatchObject({ code: 'service_unavailable', status: 503 });
    expect(roles.has(ROLE_ID)).toBe(true);
  });

  it('adds a member idempotently and writes the membership tuple each time', async () => {
    const { service, audit, written } = setup();
    await service.create({ name: 'Ops', description: null, modules: [] }, actor);
    await service.addMember(ROLE_ID, 'user_dilnoza', actor);
    await service.addMember(ROLE_ID, 'user_dilnoza', actor);
    expect(audit.actions()).toEqual(['console_role.create', 'console_role.member_add']);
    expect(written.at(-1)).toEqual([
      {
        entity: { type: 'console_role', id: ROLE_ID },
        relation: 'member',
        subject: { type: 'user', id: 'user_dilnoza' },
      },
    ]);
    await expect(service.addMember(ROLE_ID, 'user_ghost', actor)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('refuses to take console access away from the caller', async () => {
    const { service, authz } = setup();
    await expect(service.removeMember(ROLE_ID, actor.userId, actor)).rejects.toMatchObject({
      code: 'self_access_locked',
      status: 409,
    });
    expect(authz.deleteRelationships).not.toHaveBeenCalled();
  });

  it('deletes a role and every tuple naming it; deleting again still succeeds', async () => {
    const { service, audit, deleted } = setup();
    await service.create({ name: 'Ops', description: null, modules: ['queues'] }, actor);
    await service.remove(ROLE_ID, actor);
    await service.remove(ROLE_ID, actor);
    expect(audit.actions()).toEqual(['console_role.create', 'console_role.delete']);
    expect(deleted.slice(-2)).toEqual([
      {
        entity: { type: 'console_module' },
        relation: 'granted',
        subject: { type: 'console_role', ids: [ROLE_ID], relation: 'member' },
      },
      { entity: { type: 'console_role', ids: [ROLE_ID] } },
    ]);
  });
});
