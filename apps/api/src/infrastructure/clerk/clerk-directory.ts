import { Inject, Injectable } from '@nestjs/common';
import type { ClerkClient, Organization, User } from '@clerk/backend';
import { isClerkAPIResponseError } from '@clerk/backend/errors';
import {
  ensureError,
  type Locale,
  localeSchema,
  type OrganizationOnboarding,
  organizationOnboardingSchema,
  type OrganizationRole,
} from '@pintell/contracts';

import { organizationRoleFromClerk } from '../../common/auth/principal.js';
import { AppError, serviceUnavailable } from '../../common/errors/app-error.js';

/** Token of the Clerk Backend API client. */
export const CLERK_CLIENT = Symbol('CLERK_CLIENT');

/** The fields of a Clerk user that Pintell mirrors. */
export interface ClerkUserSnapshot {
  readonly id: string;
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly phone: string | null;
  readonly fullName: string | null;
  /** Only an uploaded picture; Clerk's generated avatar is left to the client. */
  readonly imageUrl: string | null;
  readonly locale: Locale | null;
}

export interface ClerkOrganizationSnapshot {
  readonly id: string;
  readonly name: string;
  readonly slug: string | null;
  readonly createdByUserId: string | null;
  /**
   * What onboarding recorded in the organization's public metadata (account
   * type, kind, country, consent); null until it is complete or when unreadable.
   */
  readonly onboarding: OrganizationOnboarding | null;
}

export interface ClerkMembershipSnapshot {
  readonly organizationId: string;
  readonly userId: string;
  readonly role: OrganizationRole;
}

/**
 * Current state of Clerk entities, read from Clerk itself. Webhook handlers use it
 * as the source of truth ("an event says something changed; read what it is now"),
 * which makes out-of-order and duplicate deliveries converge. `null` = gone.
 */
export abstract class ClerkDirectory {
  abstract getUser(userId: string): Promise<ClerkUserSnapshot | null>;
  abstract getOrganization(organizationId: string): Promise<ClerkOrganizationSnapshot | null>;
  abstract getMembership(
    organizationId: string,
    userId: string,
  ): Promise<ClerkMembershipSnapshot | null>;
  abstract renameOrganization(organizationId: string, name: string): Promise<void>;
  /** Ends a membership in Clerk; one that is already gone counts as removed. */
  abstract removeMembership(organizationId: string, userId: string): Promise<void>;
}

function localeOf(value: string | null): Locale | null {
  const parsed = localeSchema.safeParse(value?.slice(0, 2).toLowerCase());
  return parsed.success ? parsed.data : null;
}

export function userSnapshot(user: User): ClerkUserSnapshot {
  const email = user.primaryEmailAddress;
  return {
    id: user.id,
    email: email?.emailAddress ?? null,
    emailVerified: email?.verification?.status === 'verified',
    phone: user.primaryPhoneNumber?.phoneNumber ?? null,
    fullName: user.fullName,
    imageUrl: user.hasImage ? user.imageUrl : null,
    locale: localeOf(user.locale),
  };
}

export function organizationSnapshot(organization: Organization): ClerkOrganizationSnapshot {
  return {
    id: organization.id,
    name: organization.name,
    slug: organization.slug === '' ? null : organization.slug,
    createdByUserId: organization.createdBy ?? null,
    onboarding: onboardingOf(organization.publicMetadata),
  };
}

/** Onboarding metadata as Pintell's servers wrote it; anything else reads as not onboarded. */
export function onboardingOf(
  metadata: Organization['publicMetadata'],
): OrganizationOnboarding | null {
  const parsed = organizationOnboardingSchema.safeParse(metadata ?? {});
  return parsed.success ? parsed.data : null;
}

@Injectable()
export class ClerkBackendDirectory extends ClerkDirectory {
  constructor(@Inject(CLERK_CLIENT) private readonly clerk: ClerkClient) {
    super();
  }

  async getUser(userId: string): Promise<ClerkUserSnapshot | null> {
    const user = await this.call(() => this.clerk.users.getUser(userId));
    return user === null ? null : userSnapshot(user);
  }

  async getOrganization(organizationId: string): Promise<ClerkOrganizationSnapshot | null> {
    const organization = await this.call(() =>
      this.clerk.organizations.getOrganization({ organizationId }),
    );
    return organization === null ? null : organizationSnapshot(organization);
  }

  async getMembership(
    organizationId: string,
    userId: string,
  ): Promise<ClerkMembershipSnapshot | null> {
    const page = await this.call(() =>
      this.clerk.organizations.getOrganizationMembershipList({
        organizationId,
        userId: [userId],
        limit: 1,
      }),
    );
    const membership = page?.data[0];
    if (membership === undefined || membership.publicUserData?.userId !== userId) {
      return null;
    }
    return { organizationId, userId, role: organizationRoleFromClerk(membership.role) };
  }

  async renameOrganization(organizationId: string, name: string): Promise<void> {
    const renamed = await this.call(() =>
      this.clerk.organizations.updateOrganization(organizationId, { name }),
    );
    if (renamed === null) {
      throw new AppError('organization_required', 403);
    }
  }

  async removeMembership(organizationId: string, userId: string): Promise<void> {
    await this.call(() =>
      this.clerk.organizations.deleteOrganizationMembership({ organizationId, userId }),
    );
  }

  /** 404 means gone; any other failure is an outage the caller may retry (503). */
  private async call<Result>(request: () => Promise<Result>): Promise<Result | null> {
    try {
      return await request();
    } catch (error) {
      if (isClerkAPIResponseError(error) && error.status === 404) {
        return null;
      }
      throw serviceUnavailable(ensureError(error));
    }
  }
}
