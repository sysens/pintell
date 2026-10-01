import { Injectable } from '@nestjs/common';
import type { ConsoleModule, ConsoleUserListQuery } from '@pintell/contracts';
import type { DatabaseHandle, Executor } from '@pintell/db';
import { consoleRoleMembers, consoleRoles, users } from '@pintell/db/schema';
import { and, asc, eq, exists, inArray, isNotNull, isNull, or, type SQL, sql } from 'drizzle-orm';

import { toLimitOffset } from '../../../common/http/pagination.js';
import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { countAll, matchesText } from '../shared/sql.js';

export interface ConsoleUserRow {
  readonly id: string;
  readonly email: string | null;
  readonly fullName: string | null;
  readonly imageUrl: string | null;
  readonly lastSeenAt: Date | null;
  readonly deactivatedAt: Date | null;
  readonly superAdminRevokedAt: Date | null;
  readonly createdAt: Date;
}

export interface UserRoleRow {
  readonly userId: string;
  readonly roleId: string;
  readonly name: string;
  readonly modules: ConsoleModule[];
}

function membership(roleId?: string): SQL {
  return exists(
    sql`(select 1 from ${consoleRoleMembers} where ${consoleRoleMembers.userId} = ${users.id}${
      roleId === undefined ? sql`` : sql` and ${consoleRoleMembers.roleId} = ${roleId}`
    })`,
  );
}

const userColumns = {
  id: users.id,
  email: users.email,
  fullName: users.fullName,
  imageUrl: users.imageUrl,
  lastSeenAt: users.lastSeenAt,
  deactivatedAt: users.deactivatedAt,
  superAdminRevokedAt: users.superAdminRevokedAt,
  createdAt: users.createdAt,
};

/**
 * Who the list shows. By default people with console access — a role or
 * super-admin (from Permify) — and people an operator deactivated, who have
 * lost their roles but must stay findable to be reactivated. `everyone`
 * searches every signed-up person (to add a new operator).
 */
export function consoleUserConditions(
  query: ConsoleUserListQuery,
  superAdminIds: readonly string[],
): SQL[] {
  const superAdmin = inArray(users.id, [...superAdminIds]);
  const conditions: SQL[] = [isNull(users.deletedAt)];
  if (query.everyone !== true) {
    const reachable = or(superAdmin, membership(), isNotNull(users.deactivatedAt));
    conditions.push(reachable ?? superAdmin);
  }
  if (query.superAdminOnly === true) {
    conditions.push(superAdmin);
  }
  if (query.deactivatedOnly === true) {
    conditions.push(isNotNull(users.deactivatedAt));
  }
  if (query.roleId !== undefined) {
    conditions.push(membership(query.roleId));
  }
  if (query.q !== undefined) {
    conditions.push(matchesText(query.q, [users.email, users.fullName]));
  }
  return conditions;
}

/** People who can open the console, and the writes that change who can. */
@Injectable()
export class ConsoleUsersRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  async list(
    query: ConsoleUserListQuery,
    superAdminIds: readonly string[],
  ): Promise<{ rows: ConsoleUserRow[]; total: number }> {
    const where = and(...consoleUserConditions(query, superAdminIds));
    const superAdmin = inArray(users.id, [...superAdminIds]);
    const { limit, offset } = toLimitOffset(query);
    const [rows, totals] = await Promise.all([
      this.database.db
        .select(userColumns)
        .from(users)
        .where(where)
        .orderBy(
          sql`(${superAdmin}) desc`,
          sql`(${users.deactivatedAt} is not null)`,
          sql`lower(coalesce(${users.fullName}, ${users.email}, ${users.id}))`,
          asc(users.id),
        )
        .limit(limit)
        .offset(offset),
      this.database.db.select({ count: countAll() }).from(users).where(where),
    ]);
    return { rows, total: totals[0]?.count ?? 0 };
  }

  /** A person not deleted in Clerk, whatever their console access. */
  async find(
    userId: string,
    executor: Executor = this.database.db,
  ): Promise<ConsoleUserRow | null> {
    const [row] = await executor
      .select(userColumns)
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  async roles(userIds: readonly string[]): Promise<UserRoleRow[]> {
    if (userIds.length === 0) {
      return [];
    }
    return this.database.db
      .select({
        userId: consoleRoleMembers.userId,
        roleId: consoleRoles.id,
        name: consoleRoles.name,
        modules: consoleRoles.modules,
      })
      .from(consoleRoleMembers)
      .innerJoin(consoleRoles, eq(consoleRoles.id, consoleRoleMembers.roleId))
      .where(inArray(consoleRoleMembers.userId, [...userIds]))
      .orderBy(asc(consoleRoles.name));
  }

  async setDeactivated(userId: string, at: Date | null, executor: Executor): Promise<void> {
    await executor.update(users).set({ deactivatedAt: at }).where(eq(users.id, userId));
  }

  async setSuperAdminRevoked(userId: string, at: Date | null, executor: Executor): Promise<void> {
    await executor.update(users).set({ superAdminRevokedAt: at }).where(eq(users.id, userId));
  }

  /** Ends every console role membership of the person; returns the roles it ended. */
  async leaveRoles(userId: string, executor: Executor): Promise<string[]> {
    const removed = await executor
      .delete(consoleRoleMembers)
      .where(eq(consoleRoleMembers.userId, userId))
      .returning({ roleId: consoleRoleMembers.roleId });
    return removed.map((row) => row.roleId);
  }
}
