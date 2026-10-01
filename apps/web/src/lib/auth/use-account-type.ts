'use client';

import { useOrganization } from '@clerk/nextjs';
import type { AccountType } from '@pintell/contracts';

import { accountTypeOfMetadata } from '@/lib/onboarding/state';

/**
 * The active organization's account type in the browser, from the public
 * metadata onboarding wrote on it: menus hide what an expert does not have.
 * A company until Clerk has loaded, which is also what most accounts are.
 */
export function useActiveAccountType(): AccountType {
  const { organization } = useOrganization();
  return accountTypeOfMetadata(organization?.publicMetadata);
}
