import 'server-only';

import { clerkClient } from '@clerk/nextjs/server';

/** How many people belong to the organization, as Clerk counts them (server only). */
export async function memberCount(organizationId: string): Promise<number | null> {
  const organization = await (
    await clerkClient()
  ).organizations.getOrganization({
    organizationId,
    includeMembersCount: true,
  });
  return organization.membersCount ?? null;
}
