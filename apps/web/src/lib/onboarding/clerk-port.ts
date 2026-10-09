import 'server-only';

import { clerkClient } from '@clerk/nextjs/server';
import type { OrganizationOnboarding } from '@pintell/contracts';

import { consentPatch } from './consent';
import type { ExpertRegistrationPort } from './registration';
import { VENDOR_DATA_CONSENT_VERSION } from './schema';

/** Organizations one person may belong to; far more than anyone has. */
const MEMBERSHIP_PAGE = 100;

type Clerk = Awaited<ReturnType<typeof clerkClient>>;

/**
 * The administrator's consent to the organization's data being processed, on
 * their private metadata (never readable by the browser), one record per
 * organization: a member of a company who registers as an expert has consented
 * for both. No server reads it back; it is the record of who agreed and when.
 */
async function recordConsent(
  clerk: Clerk,
  userId: string,
  organizationId: string,
  acceptedAt: string,
): Promise<void> {
  const user = await clerk.users.getUser(userId);
  await clerk.users.updateUserMetadata(userId, {
    privateMetadata: consentPatch(user.privateMetadata, organizationId, {
      version: VENDOR_DATA_CONSENT_VERSION,
      acceptedAt,
    }),
  });
}

/** Expert registration against Clerk's Backend API (server only: it uses the secret key). */
export async function clerkRegistrationPort(): Promise<ExpertRegistrationPort> {
  const clerk = await clerkClient();
  return {
    async person(userId) {
      const user = await clerk.users.getUser(userId);
      return { fullName: user.fullName, email: user.primaryEmailAddress?.emailAddress ?? null };
    },
    async memberships(userId) {
      const page = await clerk.users.getOrganizationMembershipList({
        userId,
        limit: MEMBERSHIP_PAGE,
      });
      return page.data.map(({ organization }) => ({
        id: organization.id,
        createdBy: organization.createdBy ?? null,
        metadata: organization.publicMetadata,
      }));
    },
    async createOrganization({ name, createdBy, onboarding }) {
      // One membership at most: Clerk itself refuses invitations to an expert account.
      const organization = await clerk.organizations.createOrganization({
        name,
        createdBy,
        maxAllowedMemberships: 1,
        publicMetadata: { ...onboarding },
      });
      return organization.id;
    },
    recordConsent: (userId, organizationId, acceptedAt) =>
      recordConsent(clerk, userId, organizationId, acceptedAt),
  };
}

/**
 * Records a company's registration: the details on the organization's public
 * metadata (which the API mirrors into its own tables) and the consent on the
 * administrator.
 */
export async function saveCompanyOnboarding(input: {
  organizationId: string;
  userId: string;
  onboarding: OrganizationOnboarding;
  acceptedAt: string;
}): Promise<void> {
  const clerk = await clerkClient();
  await Promise.all([
    clerk.organizations.updateOrganizationMetadata(input.organizationId, {
      publicMetadata: { ...input.onboarding },
    }),
    recordConsent(clerk, input.userId, input.organizationId, input.acceptedAt),
  ]);
}

/** What onboarding recorded on an organization so far (its public metadata). */
export async function organizationMetadata(organizationId: string): Promise<object | null> {
  const clerk = await clerkClient();
  const organization = await clerk.organizations.getOrganization({ organizationId });
  return organization.publicMetadata;
}
