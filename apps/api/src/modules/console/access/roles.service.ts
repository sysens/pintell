import { Inject, Injectable } from '@nestjs/common';
import {
  type ConsoleRole,
  type ConsoleRoleListResponse,
  type CreateConsoleRoleBody,
  ensureError,
  type UpdateConsoleRoleBody,
} from '@pintell/contracts';

import { AppError, notFound } from '../../../common/errors/app-error.js';
import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { InjectAuthz } from '../../../infrastructure/authz/authz.tokens.js';
import { PermissionsService } from '../../../infrastructure/authz/permissions.service.js';
import { auditEntry, type ConsoleActor } from '../shared/actor.js';
import { conflict, isUniqueViolation } from '../shared/errors.js';
import {
  accessNotSynced,
  applyRoleGrants,
  assertNotOwnAccess,
  dropRoleTuples,
  planRoleGrants,
  type RelationshipWriter,
} from './role-grants.js';
import { type RoleRow, RolesRepository, type RoleWrite } from './roles.repository.js';

export type RoleStore = Pick<
  RolesRepository,
  | 'transaction'
  | 'list'
  | 'find'
  | 'findByName'
  | 'insert'
  | 'update'
  | 'delete'
  | 'userExists'
  | 'addMember'
  | 'removeMember'
>;
export type AuditWriter = Pick<AuditService, 'record'>;
export type DecisionCache = Pick<PermissionsService, 'clearDecisions'>;

export function toConsoleRole(row: RoleRow): ConsoleRole {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    modules: row.modules,
    memberCount: row.memberCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function sameRole(row: RoleRow, write: RoleWrite): boolean {
  const modules = new Set(write.modules);
  return (
    row.name === write.name &&
    row.description === write.description &&
    row.modules.length === modules.size &&
    row.modules.every((module) => modules.has(module))
  );
}

const nameTaken = (): AppError => conflict('A role with this name already exists.');

/**
 * Operator roles (L-43), platform administrators only. Every change commits
 * the row and its audit entry first, then reconciles Permify; a Permify
 * failure answers 503 and the same request again repairs the tuples.
 */
@Injectable()
export class RolesService {
  constructor(
    @Inject(RolesRepository) private readonly roles: RoleStore,
    @Inject(AuditService) private readonly audit: AuditWriter,
    @InjectAuthz() private readonly authz: RelationshipWriter,
    @Inject(PermissionsService) private readonly permissions: DecisionCache,
  ) {}

  async list(): Promise<ConsoleRoleListResponse> {
    return { items: (await this.roles.list()).map(toConsoleRole) };
  }

  /**
   * An identical role under the same name is taken to be this request
   * repeated (its first attempt failed in Permify): its grants are reconciled
   * and it is returned. A different role under the name is a conflict.
   */
  async create(body: CreateConsoleRoleBody, actor: ConsoleActor): Promise<ConsoleRole> {
    const write: RoleWrite = body;
    let id: string;
    try {
      id = await this.roles.transaction(async (tx) => {
        const created = await this.roles.insert(write, tx);
        await this.audit.record(
          auditEntry(actor, {
            action: 'console_role.create',
            targetType: 'console_role',
            targetId: created,
            metadata: { name: write.name, modules: [...write.modules] },
          }),
          tx,
        );
        return created;
      });
    } catch (error) {
      const failure = ensureError(error);
      if (!isUniqueViolation(failure)) {
        throw failure;
      }
      const existing = await this.roles.findByName(write.name);
      if (existing === null || !sameRole(existing, write)) {
        throw nameTaken();
      }
      id = existing.id;
    }
    await this.syncGrants(id, [], write.modules);
    return this.load(id);
  }

  async update(id: string, body: UpdateConsoleRoleBody, actor: ConsoleActor): Promise<ConsoleRole> {
    const before = await this.loadRow(id);
    const write: RoleWrite = {
      name: body.name ?? before.name,
      description: body.description === undefined ? before.description : body.description,
      modules: body.modules ?? before.modules,
    };
    const plan = planRoleGrants(before.modules, write.modules);
    if (!sameRole(before, write)) {
      try {
        await this.roles.transaction(async (tx) => {
          await this.roles.update(id, write, tx);
          await this.audit.record(
            auditEntry(actor, {
              action: 'console_role.update',
              targetType: 'console_role',
              targetId: id,
              metadata: {
                name: { before: before.name, after: write.name },
                description: { before: before.description, after: write.description },
                modulesAdded: plan.added,
                modulesRemoved: plan.removed,
              },
            }),
            tx,
          );
        });
      } catch (error) {
        const failure = ensureError(error);
        throw isUniqueViolation(failure) ? nameTaken() : failure;
      }
    }
    await this.syncGrants(id, before.modules, write.modules);
    return this.load(id);
  }

  /** Idempotent: a missing role still has any tuples left behind removed. */
  async remove(id: string, actor: ConsoleActor): Promise<void> {
    const before = await this.roles.find(id);
    if (before !== null) {
      await this.roles.transaction(async (tx) => {
        if (await this.roles.delete(id, tx)) {
          await this.audit.record(
            auditEntry(actor, {
              action: 'console_role.delete',
              targetType: 'console_role',
              targetId: id,
              metadata: { name: before.name, modules: before.modules, members: before.memberCount },
            }),
            tx,
          );
        }
      });
    }
    await dropRoleTuples(this.authz, id);
    this.permissions.clearDecisions();
  }

  async addMember(roleId: string, userId: string, actor: ConsoleActor): Promise<ConsoleRole> {
    await this.loadRow(roleId);
    if (!(await this.roles.userExists(userId))) {
      throw notFound('The user does not exist.');
    }
    await this.roles.transaction(async (tx) => {
      if (await this.roles.addMember(roleId, userId, tx)) {
        await this.audit.record(
          auditEntry(actor, {
            action: 'console_role.member_add',
            targetType: 'console_role',
            targetId: roleId,
            metadata: { userId },
          }),
          tx,
        );
      }
    });
    try {
      await this.authz.writeRelationships([
        {
          entity: { type: 'console_role', id: roleId },
          relation: 'member',
          subject: { type: 'user', id: userId },
        },
      ]);
    } catch (error) {
      throw accessNotSynced(ensureError(error));
    }
    this.permissions.clearDecisions();
    return this.load(roleId);
  }

  /** Idempotent; refuses to take access away from the caller's own account. */
  async removeMember(roleId: string, userId: string, actor: ConsoleActor): Promise<void> {
    assertNotOwnAccess(actor.userId, userId);
    await this.roles.transaction(async (tx) => {
      if (await this.roles.removeMember(roleId, userId, tx)) {
        await this.audit.record(
          auditEntry(actor, {
            action: 'console_role.member_remove',
            targetType: 'console_role',
            targetId: roleId,
            metadata: { userId },
          }),
          tx,
        );
      }
    });
    try {
      await this.authz.deleteRelationships({
        entity: { type: 'console_role', ids: [roleId] },
        relation: 'member',
        subject: { type: 'user', ids: [userId] },
      });
    } catch (error) {
      throw accessNotSynced(ensureError(error));
    }
    this.permissions.clearDecisions();
  }

  private async syncGrants(
    id: string,
    before: RoleWrite['modules'],
    after: RoleWrite['modules'],
  ): Promise<void> {
    await applyRoleGrants(this.authz, id, planRoleGrants(before, after));
    this.permissions.clearDecisions();
  }

  private async loadRow(id: string): Promise<RoleRow> {
    const row = await this.roles.find(id);
    if (row === null) {
      throw notFound('The role does not exist.');
    }
    return row;
  }

  private async load(id: string): Promise<ConsoleRole> {
    return toConsoleRole(await this.loadRow(id));
  }
}
