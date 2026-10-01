import { Inject, Injectable } from '@nestjs/common';
import { type Authz, PLATFORM_ID, superAdminTuple, type WriteResult } from '@pintell/authz';
import { type ConsoleUser, ensureError } from '@pintell/contracts';

import { AppError, notFound } from '../../../common/errors/app-error.js';
import { AuditService } from '../../../infrastructure/audit/audit.service.js';
import { InjectAuthz } from '../../../infrastructure/authz/authz.tokens.js';
import { PermissionsService } from '../../../infrastructure/authz/permissions.service.js';
import { RedisLockService } from '../../../infrastructure/redis/redis-lock.service.js';
import { auditEntry, type ConsoleActor } from '../shared/actor.js';
import { conflict } from '../shared/errors.js';
import { AccountBans } from './account-bans.js';
import { type ConsoleUserRow, ConsoleUsersRepository } from './console-users.repository.js';
import { ConsoleUsersService } from './console-users.service.js';
import { accessNotSynced, assertNotOwnAccess } from './role-grants.js';
import { superAdminIds } from './super-admins.js';

export type UserAdminStore = Pick<
  ConsoleUsersRepository,
  'transaction' | 'find' | 'setDeactivated' | 'setSuperAdminRevoked' | 'leaveRoles'
>;
export type UserReader = Pick<ConsoleUsersService, 'detail'>;
export type AuditWriter = Pick<AuditService, 'record'>;
export type AccessWriter = Pick<
  Authz,
  'writeRelationships' | 'deleteRelationships' | 'lookupSubjectIds'
>;
export type DecisionCache = Pick<PermissionsService, 'clearDecisions'>;
export type ExclusiveRunner = Pick<RedisLockService, 'runExclusive'>;
export type BanWriter = Pick<AccountBans, 'ban' | 'unban'>;

/** Serialises every change that can remove a super-admin, so two cannot remove the last two. */
const SUPER_ADMIN_LOCK = 'console:super-admins';
const LOCK_TTL_MS = 15_000;

const lastSuperAdmin = (): AppError =>
  conflict('The last super-admin cannot lose that access; make someone else super-admin first.');

/** Where a Clerk failure left an already committed change. */
function banNotSynced(cause: AppError): AppError {
  if (cause.code !== 'service_unavailable') {
    return cause;
  }
  return new AppError(
    'service_unavailable',
    503,
    'The change is saved, but signing in could not be updated in Clerk yet. Send the same request again to finish.',
    { cause, retryAfterSeconds: 5 },
  );
}

/**
 * Super-admin and deactivation (L-43), for super-admins only. People sign up
 * in Clerk; the console decides what they may do and whether they may sign in.
 *
 * Every change commits its row and audit entry first, then Permify, then
 * Clerk; a failure after the commit answers 503 and the same request finishes
 * the work. Nobody changes their own access here, and the last super-admin is
 * never removed: those checks run under one lock, so two operators cannot
 * each remove the other.
 */
@Injectable()
export class ConsoleUserAdminService {
  constructor(
    @Inject(ConsoleUsersRepository) private readonly users: UserAdminStore,
    @Inject(ConsoleUsersService) private readonly reader: UserReader,
    @Inject(AuditService) private readonly audit: AuditWriter,
    @InjectAuthz() private readonly authz: AccessWriter,
    @Inject(PermissionsService) private readonly permissions: DecisionCache,
    @Inject(RedisLockService) private readonly locks: ExclusiveRunner,
    @Inject(AccountBans) private readonly bans: BanWriter,
  ) {}

  async grantSuperAdmin(userId: string, actor: ConsoleActor): Promise<ConsoleUser> {
    const user = await this.load(userId);
    if (user.deactivatedAt !== null) {
      throw conflict('Reactivate the account before making it a super-admin.');
    }
    const isSuperAdmin = (await superAdminIds(this.authz)).has(userId);
    if (!isSuperAdmin || user.superAdminRevokedAt !== null) {
      await this.users.transaction(async (tx) => {
        await this.users.setSuperAdminRevoked(userId, null, tx);
        if (!isSuperAdmin) {
          await this.audit.record(
            auditEntry(actor, {
              action: 'console_user.super_admin_grant',
              targetType: 'console_user',
              targetId: userId,
            }),
            tx,
          );
        }
      });
    }
    await this.syncAccess(() => this.authz.writeRelationships([superAdminTuple(userId)]));
    return this.reader.detail(userId);
  }

  async revokeSuperAdmin(
    userId: string,
    actor: ConsoleActor,
    now: Date = new Date(),
  ): Promise<ConsoleUser> {
    assertNotOwnAccess(actor.userId, userId);
    const user = await this.load(userId);
    await this.exclusive(async () => {
      const admins = await superAdminIds(this.authz);
      if (!admins.has(userId)) {
        return;
      }
      if (admins.size <= 1) {
        throw lastSuperAdmin();
      }
      if (user.superAdminRevokedAt === null) {
        await this.users.transaction(async (tx) => {
          await this.users.setSuperAdminRevoked(userId, now, tx);
          await this.audit.record(
            auditEntry(actor, {
              action: 'console_user.super_admin_revoke',
              targetType: 'console_user',
              targetId: userId,
            }),
            tx,
          );
        });
      }
      await this.syncAccess(() => this.dropSuperAdmin(userId));
    });
    return this.reader.detail(userId);
  }

  /**
   * Bans the account in Clerk and ends its console access: role memberships
   * (listed in the audit entry, so they can be given back) and super-admin.
   * Reactivating restores signing in, not the roles.
   */
  async deactivate(
    userId: string,
    actor: ConsoleActor,
    now: Date = new Date(),
  ): Promise<ConsoleUser> {
    assertNotOwnAccess(actor.userId, userId);
    const user = await this.load(userId);
    await this.exclusive(async () => {
      const admins = await superAdminIds(this.authz);
      const wasSuperAdmin = admins.has(userId);
      if (wasSuperAdmin && admins.size <= 1) {
        throw lastSuperAdmin();
      }
      await this.users.transaction(async (tx) => {
        const roles = await this.users.leaveRoles(userId, tx);
        if (user.deactivatedAt !== null) {
          return;
        }
        await this.users.setDeactivated(userId, now, tx);
        if (wasSuperAdmin) {
          await this.users.setSuperAdminRevoked(userId, now, tx);
        }
        await this.audit.record(
          auditEntry(actor, {
            action: 'console_user.deactivate',
            targetType: 'console_user',
            targetId: userId,
            metadata: { roles, superAdmin: wasSuperAdmin },
          }),
          tx,
        );
      });
      await this.syncAccess(async () => {
        const dropped = await this.authz.deleteRelationships({
          entity: { type: 'console_role' },
          relation: 'member',
          subject: { type: 'user', ids: [userId] },
        });
        return wasSuperAdmin ? this.dropSuperAdmin(userId) : dropped;
      });
    });
    await this.syncBan(() => this.bans.ban(userId));
    return this.reader.detail(userId);
  }

  async reactivate(userId: string, actor: ConsoleActor): Promise<ConsoleUser> {
    const user = await this.load(userId);
    if (user.deactivatedAt !== null) {
      await this.users.transaction(async (tx) => {
        await this.users.setDeactivated(userId, null, tx);
        await this.audit.record(
          auditEntry(actor, {
            action: 'console_user.reactivate',
            targetType: 'console_user',
            targetId: userId,
          }),
          tx,
        );
      });
    }
    await this.syncBan(() => this.bans.unban(userId));
    return this.reader.detail(userId);
  }

  private async load(userId: string): Promise<ConsoleUserRow> {
    const user = await this.users.find(userId);
    if (user === null) {
      throw notFound('The user does not exist.');
    }
    return user;
  }

  private dropSuperAdmin(userId: string): Promise<WriteResult> {
    return this.authz.deleteRelationships({
      entity: { type: 'platform', ids: [PLATFORM_ID] },
      relation: 'super_admin',
      subject: { type: 'user', ids: [userId] },
    });
  }

  private async syncAccess(write: () => Promise<WriteResult>): Promise<void> {
    try {
      await write();
    } catch (error) {
      throw accessNotSynced(ensureError(error));
    }
    this.permissions.clearDecisions();
  }

  private async syncBan(write: () => Promise<void>): Promise<void> {
    try {
      await write();
    } catch (error) {
      const failure = ensureError(error);
      throw failure instanceof AppError ? banNotSynced(failure) : failure;
    }
  }

  private async exclusive(work: () => Promise<void>): Promise<void> {
    const outcome = await this.locks.runExclusive(SUPER_ADMIN_LOCK, LOCK_TTL_MS, work);
    if (outcome.status === 'busy') {
      throw new AppError('conflict', 409, 'Another access change is in progress; retry shortly.', {
        retryAfterSeconds: 2,
      });
    }
  }
}
