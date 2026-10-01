import { type Authz, consoleModuleGrantTuple } from '@pintell/authz';
import { CONSOLE_MODULES, type ConsoleModule, ensureError } from '@pintell/contracts';

import { AppError } from '../../../common/errors/app-error.js';

export interface GrantPlan {
  /** Modules the role holds after the change (all written: writes are idempotent). */
  readonly grant: ConsoleModule[];
  /** Every other module (all deleted: heals a revoke an earlier failed request never made). */
  readonly revoke: ConsoleModule[];
  /** The actual difference, for the audit row. */
  readonly added: ConsoleModule[];
  readonly removed: ConsoleModule[];
}

/**
 * The Permify tuples a role should have, as a full reconcile rather than a
 * diff against the stored row: when a previous request committed the row but
 * failed in Permify, the row already equals the target, so a diff would find
 * nothing to fix. Reconciling the complete set makes every retry repair it.
 */
export function planRoleGrants(
  before: readonly ConsoleModule[],
  after: readonly ConsoleModule[],
): GrantPlan {
  const target = new Set(after);
  const previous = new Set(before);
  return {
    grant: CONSOLE_MODULES.filter((module) => target.has(module)),
    revoke: CONSOLE_MODULES.filter((module) => !target.has(module)),
    added: CONSOLE_MODULES.filter((module) => target.has(module) && !previous.has(module)),
    removed: CONSOLE_MODULES.filter((module) => previous.has(module) && !target.has(module)),
  };
}

/** Where a Permify write left an already committed change. */
export function accessNotSynced(cause: Error): AppError {
  return new AppError(
    'service_unavailable',
    503,
    'The change is saved, but console access could not be updated yet. Send the same request again to finish.',
    { cause, retryAfterSeconds: 5 },
  );
}

export type RelationshipWriter = Pick<Authz, 'writeRelationships' | 'deleteRelationships'>;

/**
 * Writes `console_module:<m>#granted@console_role:<r>#member` for every held
 * module and deletes it for every other one. An empty id list in a Permify
 * delete filter means "every entity", so an empty side is skipped, never sent.
 */
export async function applyRoleGrants(
  authz: RelationshipWriter,
  roleId: string,
  plan: Pick<GrantPlan, 'grant' | 'revoke'>,
): Promise<void> {
  try {
    if (plan.grant.length > 0) {
      await authz.writeRelationships(
        plan.grant.map((module) => consoleModuleGrantTuple(module, roleId)),
      );
    }
    if (plan.revoke.length > 0) {
      await authz.deleteRelationships({
        entity: { type: 'console_module', ids: plan.revoke },
        relation: 'granted',
        subject: { type: 'console_role', ids: [roleId], relation: 'member' },
      });
    }
  } catch (error) {
    throw accessNotSynced(ensureError(error));
  }
}

/** Every tuple naming the role: its module grants and its members. */
export async function dropRoleTuples(authz: RelationshipWriter, roleId: string): Promise<void> {
  try {
    await authz.deleteRelationships({
      entity: { type: 'console_module' },
      relation: 'granted',
      subject: { type: 'console_role', ids: [roleId], relation: 'member' },
    });
    await authz.deleteRelationships({ entity: { type: 'console_role', ids: [roleId] } });
  } catch (error) {
    throw accessNotSynced(ensureError(error));
  }
}

/**
 * Self-lockout guard (legacy `own_access_locked`): an operator never takes
 * console access away from their own account through the console. Super-admin
 * itself is granted outside the console and has no endpoint that removes it;
 * user deletion is Clerk's, so `self_delete` has no console route to guard.
 */
export function assertNotOwnAccess(actorUserId: string, targetUserId: string): void {
  if (actorUserId === targetUserId) {
    throw new AppError('self_access_locked', 409);
  }
}

/** A role's effective modules for a member: the union of their roles', in module order. */
export function effectiveModules(
  isSuperAdmin: boolean,
  roles: readonly { readonly modules: readonly ConsoleModule[] }[],
): ConsoleModule[] {
  if (isSuperAdmin) {
    return [...CONSOLE_MODULES];
  }
  const held = new Set(roles.flatMap((role) => role.modules));
  return CONSOLE_MODULES.filter((module) => held.has(module));
}
