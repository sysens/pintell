import { Inject, Injectable } from '@nestjs/common';
import { accountTypeOf } from '@pintell/contracts';
import { type Analytics, maskEmail } from '@pintell/server-kit';
import { InjectPinoLogger } from 'nestjs-pino';

import type { Principal } from '../../common/auth/principal.js';
import { AppError } from '../../common/errors/app-error.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import type { ApiConfig } from '../../config/api-config.js';
import { InjectConfig } from '../../config/config.module.js';
import { InjectAnalytics } from '../../infrastructure/analytics/analytics.module.js';
import { ClerkDirectory } from '../../infrastructure/clerk/clerk-directory.js';
import { JobsService } from '../../infrastructure/queue/jobs.service.js';
import { RedisLockService } from '../../infrastructure/redis/redis-lock.service.js';
import { AccountMirror, type MirroredOrganization } from './account-mirror.repository.js';
import { AccountRelationships } from './account-relationships.js';
import { RevokedSuperAdmins } from './revoked-super-admins.js';

/** Long enough for a Clerk read plus a few writes; a crashed holder frees it this soon. */
const LOCK_TTL_MS = 15_000;
/**
 * How long a first request waits for the webhook that holds the user's lock: its
 * Clerk read and writes take well under a second, so this covers it without
 * holding the request anywhere near the lock's TTL.
 */
export const LAZY_SYNC_WAIT_MS = 3000;
const LAZY_SYNC_POLL_MS = 250;
const LAZY_SYNC_RETRY_AFTER_SECONDS = 2;
/**
 * The operator notice waits a little, so the creator's membership webhook (sent
 * right after `organization.created`) has landed and the notice can name them.
 */
const OPERATOR_NOTICE_DELAY_MS = 30_000;

/** Collaborators as the narrow shapes this service uses (tests pass plain objects). */
export type ExclusiveRunner = Pick<RedisLockService, 'runExclusive'>;
export type JobProducer = Pick<JobsService, 'enqueue'>;
export type RelationshipWriter = Pick<
  AccountRelationships,
  | 'grantSuperAdmin'
  | 'revokeUser'
  | 'markUnconfirmed'
  | 'revokeOrganization'
  | 'setMembership'
  | 'removeMembership'
>;

/**
 * A registration whose kind has not reached the mirror yet (its webhook is late
 * or never came): the next request copies it from Clerk. Only while pending, so
 * an organization that predates onboarding never costs a Clerk call per request.
 */
function awaitsOnboardingDetails(details: MirroredOrganization | null): boolean {
  return details !== null && details.kind === null && details.status === 'pending';
}

/**
 * Who asked for the reconcile: a webhook (answers 409 on contention, so Svix
 * redelivers) or the request path (`lazy`: leaves the work to the lock holder).
 */
export type SyncMode = 'webhook' | 'lazy';

/**
 * Keeps the Clerk mirror (PostgreSQL rows + Permify relationships) equal to Clerk.
 *
 * Every entry point is a level-triggered reconcile: whatever event arrived, the
 * current state is read from Clerk and written here, under a per-entity lock. Out-of-
 * order, duplicate and late deliveries therefore converge on Clerk's current state
 * without comparing event timestamps, and a delete is final (tombstones are never
 * revived). Deletion events are applied directly: Clerk ids are never reused.
 */
@Injectable()
export class AccountSyncService {
  constructor(
    private readonly directory: ClerkDirectory,
    private readonly mirror: AccountMirror,
    @Inject(AccountRelationships) private readonly relationships: RelationshipWriter,
    @Inject(RedisLockService) private readonly locks: ExclusiveRunner,
    @Inject(JobsService) private readonly jobs: JobProducer,
    @InjectAnalytics() private readonly analytics: Analytics,
    @InjectConfig() private readonly config: ApiConfig,
    @InjectPinoLogger(AccountSyncService.name) private readonly logger: LogSink,
    @Inject(RevokedSuperAdmins) private readonly revoked: Pick<RevokedSuperAdmins, 'has'>,
  ) {}

  reconcileUser(userId: string, mode: SyncMode = 'webhook'): Promise<void> {
    return this.exclusive(`clerk:user:${userId}`, mode, () => this.reconcileUserUnlocked(userId));
  }

  private async reconcileUserUnlocked(userId: string): Promise<void> {
    const user = await this.directory.getUser(userId);
    if (user === null) {
      await this.deleteUserUnlocked(userId);
      return;
    }
    await this.mirror.upsertUser(user);
    // Bootstrap: the configured operators become super-admins once Clerk has
    // verified that they own the address, unless an operator has since
    // revoked it in the console (which also records it, so it stays revoked).
    if (
      user.emailVerified &&
      user.email !== null &&
      this.config.superAdminEmails.has(user.email.toLowerCase()) &&
      !(await this.revoked.has(userId))
    ) {
      await this.relationships.grantSuperAdmin(userId);
      this.logger.info({ userId, email: maskEmail(user.email) }, 'super-admin granted');
    }
  }

  /**
   * A first request that finds the user's row missing while the `user.created`
   * webhook holds the lock waits for that webhook to write it, briefly, instead of
   * answering as if the session were invalid. Still missing then: 503 with a retry
   * hint (the web app retries `/v1/me` on it), never 401, which signs the user out.
   */
  private async syncMissingUser(userId: string): Promise<void> {
    const outcome = await this.locks.runExclusive(`clerk:user:${userId}`, LOCK_TTL_MS, () =>
      this.reconcileUserUnlocked(userId),
    );
    if (outcome.status === 'done') {
      return;
    }
    for (let waited = 0; waited < LAZY_SYNC_WAIT_MS; waited += LAZY_SYNC_POLL_MS) {
      await new Promise<void>((resolve) => setTimeout(resolve, LAZY_SYNC_POLL_MS));
      if ((await this.mirror.userState(userId)) !== 'missing') {
        return;
      }
    }
    throw new AppError('service_unavailable', 503, 'Your account is still being set up.', {
      retryAfterSeconds: LAZY_SYNC_RETRY_AFTER_SECONDS,
    });
  }

  removeUser(userId: string): Promise<void> {
    return this.exclusive(`clerk:user:${userId}`, 'webhook', () => this.deleteUserUnlocked(userId));
  }

  reconcileOrganization(organizationId: string, mode: SyncMode = 'webhook'): Promise<void> {
    return this.exclusive(`clerk:organization:${organizationId}`, mode, async () => {
      const organization = await this.directory.getOrganization(organizationId);
      if (organization === null) {
        await this.deleteOrganizationUnlocked(organizationId);
        return;
      }
      const { created } = await this.mirror.upsertOrganization(organization, async () => {
        await this.relationships.markUnconfirmed(organizationId);
        await this.jobs.enqueue(
          'notify',
          'operator-new-organization',
          { organizationId },
          { delayMs: OPERATOR_NOTICE_DELAY_MS },
        );
      });
      if (created) {
        this.analytics.capture({
          distinctId: organization.createdByUserId ?? 'system:api',
          event: 'organization_registered',
          organizationId,
        });
        this.analytics.identifyOrganization(organizationId, { status: 'pending', plan: 'trial' });
        this.logger.info({ organizationId }, 'organization registered; awaiting review');
      }
    });
  }

  removeOrganization(organizationId: string): Promise<void> {
    return this.exclusive(`clerk:organization:${organizationId}`, 'webhook', () =>
      this.deleteOrganizationUnlocked(organizationId),
    );
  }

  /** Membership events carry both ids; the membership itself is read back from Clerk. */
  reconcileMembership(
    organizationId: string,
    userId: string,
    mode: SyncMode = 'webhook',
  ): Promise<void> {
    return this.exclusive(`clerk:membership:${organizationId}:${userId}`, mode, async () => {
      const membership = await this.directory.getMembership(organizationId, userId);
      if (membership === null) {
        await this.mirror.deleteMembership(organizationId, userId);
        await this.relationships.removeMembership(organizationId, userId);
        return;
      }
      // Membership events can overtake the user and organization events.
      if ((await this.mirror.userState(userId)) === 'missing') {
        await this.reconcileUser(userId, mode);
      }
      if ((await this.mirror.organizationState(organizationId)) === 'missing') {
        await this.reconcileOrganization(organizationId, mode);
      }
      const [userState, organizationState] = await Promise.all([
        this.mirror.userState(userId),
        this.mirror.organizationState(organizationId),
      ]);
      if (userState !== 'live' || organizationState !== 'live') {
        return;
      }
      if (!(await this.admitsMember(organizationId, userId))) {
        // Clerk already caps an expert organization at one membership; this is
        // the second line of defence, so the extra person never gets access.
        this.logger.warn(
          { organizationId, userId },
          'member refused: an expert account is one person',
        );
        await this.directory.removeMembership(organizationId, userId);
        await this.mirror.deleteMembership(organizationId, userId);
        await this.relationships.removeMembership(organizationId, userId);
        return;
      }
      await this.mirror.upsertMembership(membership);
      await this.relationships.setMembership(organizationId, userId, membership.role);
    });
  }

  /**
   * Fills gaps left by a webhook that has not arrived yet (the first `/v1/me` right
   * after sign-up). Only missing rows trigger a Clerk read, so the steady state costs
   * three indexed lookups.
   */
  async ensureSynced(principal: Principal): Promise<void> {
    const { userId, organizationId } = principal;
    if ((await this.mirror.userState(userId)) === 'missing') {
      await this.syncMissingUser(userId);
    }
    if (organizationId === null) {
      return;
    }
    const [organizationState, isMember, details] = await Promise.all([
      this.mirror.organizationState(organizationId),
      this.mirror.membershipExists(organizationId, userId),
      this.mirror.organizationDetails(organizationId),
    ]);
    if (organizationState === 'missing' || (organizationState === 'live' && !isMember)) {
      await this.reconcileMembership(organizationId, userId, 'lazy');
    }
    if (awaitsOnboardingDetails(details)) {
      await this.reconcileOrganization(organizationId, 'lazy');
    }
  }

  /**
   * An expert account is one person: only the user who created its
   * organization may be a member. Company organizations admit anyone Clerk does.
   */
  private async admitsMember(organizationId: string, userId: string): Promise<boolean> {
    const details = await this.mirror.organizationDetails(organizationId);
    if (details === null || accountTypeOf(details.kind) !== 'expert') {
      return true;
    }
    const organization = await this.directory.getOrganization(organizationId);
    const creator = organization?.createdByUserId ?? null;
    return creator === null || creator === userId;
  }

  private async deleteUserUnlocked(userId: string): Promise<void> {
    await this.mirror.markUserDeleted(userId);
    await this.relationships.revokeUser(userId);
  }

  private async deleteOrganizationUnlocked(organizationId: string): Promise<void> {
    await this.mirror.markOrganizationDeleted(organizationId);
    await this.relationships.revokeOrganization(organizationId);
  }

  /**
   * A webhook that finds the entity locked answers 409 and Svix redelivers it
   * later; the lazy path simply leaves the work to whoever holds the lock.
   */
  private async exclusive(key: string, mode: SyncMode, work: () => Promise<void>): Promise<void> {
    const outcome = await this.locks.runExclusive(key, LOCK_TTL_MS, work);
    if (outcome.status === 'busy' && mode === 'webhook') {
      throw new AppError('conflict', 409, 'This account is being synchronised; retry shortly.', {
        retryAfterSeconds: 5,
      });
    }
  }
}
