'use client';

import { UserButton } from '@clerk/nextjs';
import type { AccountType } from '@pintell/contracts';
import {
  BellIcon,
  BookmarkIcon,
  Building2Icon,
  LayoutDashboardIcon,
  MessagesSquareIcon,
  SparklesIcon,
  UserRoundPenIcon,
  type LucideIcon,
} from 'lucide-react';

import { useActiveAccountType } from '@/lib/auth/use-account-type';
import type { WorkspaceKey } from '@/lib/auth/workspace';

export interface WorkspaceLink {
  key: WorkspaceKey;
  /** Locale-prefixed: Clerk navigates with the plain router, outside next-intl. */
  href: string;
  label: string;
}

/** The workspace links of each account type, labelled for it (an expert has no organization page). */
export type WorkspaceLinks = Readonly<Record<AccountType, readonly WorkspaceLink[]>>;

const ICONS: Readonly<Record<WorkspaceKey, LucideIcon>> = {
  dashboard: LayoutDashboardIcon,
  recommendations: SparklesIcon,
  chat: MessagesSquareIcon,
  savedSearches: BookmarkIcon,
  notifications: BellIcon,
  profile: UserRoundPenIcon,
  organization: Building2Icon,
};

/**
 * The account menu: Clerk's own entries (manage account, sign out) around the
 * member's workspace pages, so they cost the header no width of their own.
 * The pages follow the active account's type.
 */
export function AccountMenu({ links }: { links: WorkspaceLinks }) {
  const accountType = useActiveAccountType();
  return (
    <UserButton>
      <UserButton.MenuItems>
        <UserButton.Action label="manageAccount" />
        {links[accountType].map((link) => {
          const Icon = ICONS[link.key];
          return (
            <UserButton.Link
              key={link.key}
              href={link.href}
              label={link.label}
              labelIcon={<Icon aria-hidden="true" className="size-4" />}
            />
          );
        })}
        <UserButton.Action label="signOut" />
      </UserButton.MenuItems>
    </UserButton>
  );
}
