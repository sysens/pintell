import type { ConsoleUser } from '@pintell/contracts';

/** The super-admin and sign-in changes a super-admin can make to another person. */
export const USER_ADMIN_ACTIONS = [
  'grantSuperAdmin',
  'revokeSuperAdmin',
  'deactivate',
  'reactivate',
] as const;
export type UserAdminAction = (typeof USER_ADMIN_ACTIONS)[number];

/** The actions that take access away; they ask in red. */
export const DESTRUCTIVE_ACTIONS: ReadonlySet<UserAdminAction> = new Set([
  'revokeSuperAdmin',
  'deactivate',
]);

/**
 * Which actions apply to this person, as the operator is allowed to take them: nothing
 * that would take the operator's own access away, and nothing that removes the last
 * super-admin (the API refuses both in any case).
 */
export function availableActions(
  user: ConsoleUser,
  operatorId: string,
  superAdmins: number | null,
): UserAdminAction[] {
  const own = user.id === operatorId;
  const lastSuperAdmin = user.isSuperAdmin && superAdmins !== null && superAdmins <= 1;
  if (user.deactivatedAt !== null) {
    return ['reactivate'];
  }
  const actions: UserAdminAction[] = [];
  if (!user.isSuperAdmin) {
    actions.push('grantSuperAdmin');
  } else if (!own && !lastSuperAdmin) {
    actions.push('revokeSuperAdmin');
  }
  if (!own && !lastSuperAdmin) {
    actions.push('deactivate');
  }
  return actions;
}
