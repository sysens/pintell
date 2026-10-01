import { Inject, Injectable } from '@nestjs/common';
import type {
  ConsoleUser,
  ConsoleUserListQuery,
  ConsoleUserListResponse,
} from '@pintell/contracts';

import { notFound } from '../../../common/errors/app-error.js';
import { buildPage } from '../../../common/http/pagination.js';
import { InjectAuthz } from '../../../infrastructure/authz/authz.tokens.js';
import { isUuid } from '../shared/ids.js';
import { safeHttpUrl } from '../shared/sql.js';
import {
  type ConsoleUserRow,
  ConsoleUsersRepository,
  type UserRoleRow,
} from './console-users.repository.js';
import { effectiveModules } from './role-grants.js';
import { type SuperAdminLookup, superAdminIds } from './super-admins.js';

const MAX_EMAIL_CHARS = 320;

export type ConsoleUserReads = Pick<ConsoleUsersRepository, 'list' | 'find' | 'roles'>;

export function toConsoleUser(
  row: ConsoleUserRow,
  roles: readonly UserRoleRow[],
  isSuperAdmin: boolean,
): ConsoleUser {
  return {
    id: row.id,
    email: row.email === null ? null : row.email.slice(0, MAX_EMAIL_CHARS),
    fullName: row.fullName,
    imageUrl: safeHttpUrl(row.imageUrl),
    isSuperAdmin,
    roles: roles.map((role) => ({ id: role.roleId, name: role.name })),
    modules: effectiveModules(isSuperAdmin, roles),
    lastSignInAt: row.lastSeenAt?.toISOString() ?? null,
    deactivatedAt: row.deactivatedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * `GET /v1/console/access/users` (L-43). Super-admin is read from Permify
 * (`platform:pintell#super_admin`), the only place it is recorded; a Permify
 * outage is a 503, never a list that silently lacks the administrators.
 */
@Injectable()
export class ConsoleUsersService {
  constructor(
    @Inject(ConsoleUsersRepository) private readonly users: ConsoleUserReads,
    @InjectAuthz() private readonly authz: SuperAdminLookup,
  ) {}

  async list(query: ConsoleUserListQuery): Promise<ConsoleUserListResponse> {
    if (query.roleId !== undefined && !isUuid(query.roleId)) {
      // No role has such an id: the filter matches nobody.
      return buildPage([], query, { total: 0, isEstimate: false });
    }
    const superAdmins = await superAdminIds(this.authz);
    const { rows, total } = await this.users.list(query, [...superAdmins]);
    const roles = await this.users.roles(rows.map((row) => row.id));
    const items = rows.map((row) =>
      toConsoleUser(
        row,
        roles.filter((role) => role.userId === row.id),
        superAdmins.has(row.id),
      ),
    );
    return buildPage(items, query, { total, isEstimate: false });
  }

  /** One person as the list shows them, read after a change. */
  async detail(userId: string): Promise<ConsoleUser> {
    const row = await this.users.find(userId);
    if (row === null) {
      throw notFound('The user does not exist.');
    }
    const [roles, superAdmins] = await Promise.all([
      this.users.roles([userId]),
      superAdminIds(this.authz),
    ]);
    return toConsoleUser(row, roles, superAdmins.has(userId));
  }
}
