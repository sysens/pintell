import type { AccountType } from '@pintell/contracts';

import { routes } from '@/lib/routes';

/** A member page reached from the account menu, the menu sheet and the footer. */
export type WorkspaceKey =
  | 'dashboard'
  | 'recommendations'
  | 'chat'
  | 'savedSearches'
  | 'notifications'
  | 'profile'
  | 'organization';

/** The `webLayout.member` label of a workspace page. */
export type WorkspaceLabel = WorkspaceKey | 'expertProfile';

export interface WorkspacePage {
  key: WorkspaceKey;
  href: string;
  /** Hidden from an expert account: it has no organization to manage. */
  companyOnly?: boolean;
}

/**
 * The member's own pages, in menu order, the dashboard first. Chat is not
 * listed: members have it in the main navigation (legacy `Layout`), and a
 * second entry would only repeat it. The footer, shown to everyone, lists it
 * with these.
 */
export const WORKSPACE_PAGES: readonly WorkspacePage[] = [
  { key: 'dashboard', href: routes.dashboard },
  { key: 'recommendations', href: routes.recommendations },
  { key: 'savedSearches', href: routes.savedSearches },
  { key: 'notifications', href: routes.notifications },
  { key: 'profile', href: routes.profile },
  { key: 'organization', href: routes.organization, companyOnly: true },
];

/** The workspace pages an account of `type` has: an expert has no organization page. */
export function workspacePagesFor(type: AccountType): readonly WorkspacePage[] {
  return type === 'expert'
    ? WORKSPACE_PAGES.filter((page) => page.companyOnly !== true)
    : WORKSPACE_PAGES;
}

/** The label of a workspace page for an account of `type` ("Expert profile" for an expert). */
export function workspaceLabel(key: WorkspaceKey, type: AccountType): WorkspaceLabel {
  return key === 'profile' && type === 'expert' ? 'expertProfile' : key;
}
