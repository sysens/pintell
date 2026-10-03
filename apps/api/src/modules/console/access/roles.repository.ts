import { Injectable } from '@nestjs/common';
import type { ConsoleModule } from '@pintell/contracts';
import { type DatabaseHandle, type Executor, qualified } from '@pintell/db';
import { consoleRoleMembers, consoleRoles, users } from '@pintell/db/schema';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';

export interface RoleRow {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly modules: ConsoleModule[];
  readonly memberCount: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface RoleWrite {
  readonly name: string;
  readonly description: string | null;
  readonly modules: readonly ConsoleModule[];
}

const roleColumns = {
  id: consoleRoles.id,
  name: consoleRoles.name,
  description: consoleRoles.description,
  modules: consoleRoles.modules,
  memberCount:
    sql<number>`(select count(*) from ${consoleRoleMembers} where ${consoleRoleMembers.roleId} = ${qualified(consoleRoles.id)})`.mapWith(
      Number,
    ),
  createdAt: consoleRoles.createdAt,
  updatedAt: consoleRoles.updatedAt,
};

/** Runtime operator roles and their members (L-43); Permify holds the grants. */
@Injectable()
export class RolesRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  async list(): Promise<RoleRow[]> {
    return this.database.db.select(roleColumns).from(consoleRoles).orderBy(asc(consoleRoles.name));
  }

  async find(id: string, executor: Executor = this.database.db): Promise<RoleRow | null> {
    const [row] = await executor
      .select(roleColumns)
      .from(consoleRoles)
      .where(eq(consoleRoles.id, id))
      .limit(1);
    return row ?? null;
  }

  async findByName(name: string): Promise<RoleRow | null> {
    const [row] = await this.database.db
      .select(roleColumns)
      .from(consoleRoles)
      .where(eq(consoleRoles.name, name))
      .limit(1);
    return row ?? null;
  }

  async insert(role: RoleWrite, executor: Executor): Promise<string> {
    const [row] = await executor
      .insert(consoleRoles)
      .values({ name: role.name, description: role.description, modules: [...role.modules] })
      .returning({ id: consoleRoles.id });
    if (row === undefined) {
      throw new Error('console role insert returned no row');
    }
    return row.id;
  }

  async update(id: string, role: RoleWrite, executor: Executor): Promise<void> {
    await executor
      .update(consoleRoles)
      .set({ name: role.name, description: role.description, modules: [...role.modules] })
      .where(eq(consoleRoles.id, id));
  }

  /** Deletes the role (members cascade); returns whether a row was there. */
  async delete(id: string, executor: Executor): Promise<boolean> {
    const deleted = await executor
      .delete(consoleRoles)
      .where(eq(consoleRoles.id, id))
      .returning({ id: consoleRoles.id });
    return deleted.length > 0;
  }

  async userExists(userId: string): Promise<boolean> {
    const [row] = await this.database.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .limit(1);
    return row !== undefined;
  }

  /** Adds the membership unless it exists; returns whether this call created it. */
  async addMember(roleId: string, userId: string, executor: Executor): Promise<boolean> {
    const added = await executor
      .insert(consoleRoleMembers)
      .values({ roleId, userId })
      .onConflictDoNothing()
      .returning({ userId: consoleRoleMembers.userId });
    return added.length > 0;
  }

  async removeMember(roleId: string, userId: string, executor: Executor): Promise<boolean> {
    const removed = await executor
      .delete(consoleRoleMembers)
      .where(and(eq(consoleRoleMembers.roleId, roleId), eq(consoleRoleMembers.userId, userId)))
      .returning({ userId: consoleRoleMembers.userId });
    return removed.length > 0;
  }
}
