import { Injectable } from '@nestjs/common';
import type { OrganizationKind, OrganizationStatus } from '@pintell/contracts';
import { type DatabaseHandle, excluded } from '@pintell/db';
import { consoleRoleMembers, organizationMembers, organizations, users } from '@pintell/db/schema';
import { and, eq, isNull, sql } from 'drizzle-orm';

import type {
  ClerkMembershipSnapshot,
  ClerkOrganizationSnapshot,
  ClerkUserSnapshot,
} from '../../infrastructure/clerk/clerk-directory.js';
import { InjectDatabase } from '../../infrastructure/database/database.module.js';

/** `live`: mirrored and not deleted; `deleted`: soft-deleted tombstone; `missing`: never mirrored. */
export type MirrorState = 'live' | 'deleted' | 'missing';

/** What the sync needs to know about a live mirrored organization. */
export interface MirroredOrganization {
  /** Null until onboarding (or a profile save) declared it. */
  readonly kind: OrganizationKind | null;
  readonly status: OrganizationStatus;
}

/**
 * Writes of the Clerk mirror (`users`, `organizations`, `organization_members`).
 * Every write is idempotent and keyed by Clerk ids; a soft-deleted row is never
 * brought back, so a late `updated` event cannot resurrect a deleted account.
 */
export abstract class AccountMirror {
  abstract userState(userId: string): Promise<MirrorState>;
  abstract organizationState(organizationId: string): Promise<MirrorState>;
  /** Kind and review status of a live organization; null when missing or deleted. */
  abstract organizationDetails(organizationId: string): Promise<MirroredOrganization | null>;
  abstract membershipExists(organizationId: string, userId: string): Promise<boolean>;
  abstract upsertUser(user: ClerkUserSnapshot): Promise<void>;
  /** Tombstones the user, erases their personal data and ends their memberships. */
  abstract markUserDeleted(userId: string): Promise<void>;
  /**
   * Inserts a new organization as `pending` or refreshes its Clerk-owned fields.
   * Onboarding's kind, country and consent fill empty columns only: once set,
   * the profile editor owns them, so a late or repeated event never reverts it.
   * `onCreated` runs inside the same transaction, so a failed side effect (Permify,
   * queue) rolls the insert back and the retried delivery creates it again.
   */
  abstract upsertOrganization(
    organization: ClerkOrganizationSnapshot,
    onCreated: () => Promise<void>,
  ): Promise<{ readonly created: boolean }>;
  abstract markOrganizationDeleted(organizationId: string): Promise<void>;
  abstract upsertMembership(membership: ClerkMembershipSnapshot): Promise<void>;
  abstract deleteMembership(organizationId: string, userId: string): Promise<void>;
}

function consentedAtOf(onboarding: ClerkOrganizationSnapshot['onboarding']): Date | null {
  const at = onboarding?.consentedAt;
  return at === undefined ? null : new Date(at);
}

function stateOf(row: { deletedAt: Date | null } | undefined): MirrorState {
  if (row === undefined) {
    return 'missing';
  }
  return row.deletedAt === null ? 'live' : 'deleted';
}

@Injectable()
export class DrizzleAccountMirror extends AccountMirror {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {
    super();
  }

  async userState(userId: string): Promise<MirrorState> {
    const [row] = await this.database.db
      .select({ deletedAt: users.deletedAt })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return stateOf(row);
  }

  async organizationState(organizationId: string): Promise<MirrorState> {
    const [row] = await this.database.db
      .select({ deletedAt: organizations.deletedAt })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .limit(1);
    return stateOf(row);
  }

  async organizationDetails(organizationId: string): Promise<MirroredOrganization | null> {
    const [row] = await this.database.db
      .select({ kind: organizations.kind, status: organizations.status })
      .from(organizations)
      .where(and(eq(organizations.id, organizationId), isNull(organizations.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  async membershipExists(organizationId: string, userId: string): Promise<boolean> {
    const [row] = await this.database.db
      .select({ userId: organizationMembers.userId })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, organizationId),
          eq(organizationMembers.userId, userId),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  async upsertUser(user: ClerkUserSnapshot): Promise<void> {
    await this.database.db
      .insert(users)
      .values({
        id: user.id,
        email: user.email,
        phone: user.phone,
        fullName: user.fullName,
        imageUrl: user.imageUrl,
        locale: user.locale,
      })
      .onConflictDoUpdate({
        target: users.id,
        set: {
          email: excluded(users.email),
          phone: excluded(users.phone),
          fullName: excluded(users.fullName),
          imageUrl: excluded(users.imageUrl),
          // A locale chosen in Pintell is kept when Clerk has none.
          locale: sql`coalesce(${excluded(users.locale)}, ${users.locale})`,
        },
        setWhere: isNull(users.deletedAt),
      });
  }

  async markUserDeleted(userId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ deletedAt: new Date(), email: null, phone: null, fullName: null, imageUrl: null })
        .where(and(eq(users.id, userId), isNull(users.deletedAt)));
      await tx.delete(organizationMembers).where(eq(organizationMembers.userId, userId));
      await tx.delete(consoleRoleMembers).where(eq(consoleRoleMembers.userId, userId));
    });
  }

  async upsertOrganization(
    organization: ClerkOrganizationSnapshot,
    onCreated: () => Promise<void>,
  ): Promise<{ readonly created: boolean }> {
    return this.database.db.transaction(async (tx) => {
      const onboarding = organization.onboarding;
      const [row] = await tx
        .insert(organizations)
        .values({
          id: organization.id,
          name: organization.name,
          slug: organization.slug,
          kind: onboarding?.kind ?? null,
          country: onboarding?.country ?? null,
          consentedAt: consentedAtOf(onboarding),
        })
        .onConflictDoUpdate({
          target: organizations.id,
          set: {
            name: excluded(organizations.name),
            slug: excluded(organizations.slug),
            kind: sql`coalesce(${organizations.kind}, ${excluded(organizations.kind)})`,
            country: sql`coalesce(${organizations.country}, ${excluded(organizations.country)})`,
            consentedAt: sql`coalesce(${organizations.consentedAt}, ${excluded(organizations.consentedAt)})`,
          },
          setWhere: isNull(organizations.deletedAt),
        })
        // xmax is 0 only on a freshly inserted row version.
        .returning({ created: sql<boolean>`(xmax = 0)` });
      const created = row?.created === true;
      if (created) {
        await onCreated();
      }
      return { created };
    });
  }

  async markOrganizationDeleted(organizationId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      await tx
        .update(organizations)
        .set({ deletedAt: new Date() })
        .where(and(eq(organizations.id, organizationId), isNull(organizations.deletedAt)));
      await tx
        .delete(organizationMembers)
        .where(eq(organizationMembers.organizationId, organizationId));
    });
  }

  async upsertMembership(membership: ClerkMembershipSnapshot): Promise<void> {
    await this.database.db
      .insert(organizationMembers)
      .values({
        organizationId: membership.organizationId,
        userId: membership.userId,
        role: membership.role,
      })
      .onConflictDoUpdate({
        target: [organizationMembers.organizationId, organizationMembers.userId],
        set: { role: excluded(organizationMembers.role) },
      });
  }

  async deleteMembership(organizationId: string, userId: string): Promise<void> {
    await this.database.db
      .delete(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, organizationId),
          eq(organizationMembers.userId, userId),
        ),
      );
  }
}
