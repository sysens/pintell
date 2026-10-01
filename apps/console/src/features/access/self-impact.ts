import { CONSOLE_MODULES, type ConsoleModule, type ConsoleRole } from '@pintell/contracts';

/** The signed-in operator and the console roles they hold. */
export interface OperatorRoles {
  readonly userId: string;
  readonly roleIds: readonly string[];
}

/** An access change an operator is about to confirm. */
export type AccessChange =
  | { readonly kind: 'removeMember'; readonly roleId: string; readonly userId: string }
  | { readonly kind: 'deleteRole'; readonly roleId: string }
  | {
      readonly kind: 'updateModules';
      readonly roleId: string;
      readonly modules: readonly ConsoleModule[];
    }
  | {
      readonly kind: 'setRoles';
      readonly userId: string;
      /** The roles the person holds now (their row), and the roles they will hold. */
      readonly before: readonly string[];
      readonly after: readonly string[];
    };

export interface SelfImpact {
  /** The change takes something away from the operator's own roles. */
  readonly affectsSelf: boolean;
  /** Sections the operator's roles open now and would no longer open, in contract order. */
  readonly lostModules: readonly ConsoleModule[];
}

export const NO_SELF_IMPACT: SelfImpact = { affectsSelf: false, lostModules: [] };

type ModulesOf = (roleId: string) => readonly ConsoleModule[];

function union(roleIds: Iterable<string>, modulesOf: ModulesOf): Set<ConsoleModule> {
  const modules = new Set<ConsoleModule>();
  for (const roleId of roleIds) {
    for (const granted of modulesOf(roleId)) {
      modules.add(granted);
    }
  }
  return modules;
}

function without(roleIds: Iterable<string>, roleId: string): Set<string> {
  const next = new Set(roleIds);
  next.delete(roleId);
  return next;
}

function impact(
  before: ReadonlySet<string>,
  after: ReadonlySet<string>,
  modulesBefore: ModulesOf,
  modulesAfter: ModulesOf,
): SelfImpact {
  const kept = union(after, modulesAfter);
  const had = union(before, modulesBefore);
  return {
    affectsSelf: true,
    lostModules: CONSOLE_MODULES.filter((module) => had.has(module) && !kept.has(module)),
  };
}

/**
 * Whether confirming `change` takes access away from the operator, and which sections
 * their roles would stop opening. A change that only adds (a role, a section) never
 * affects them. The sections lost may be none when another role still grants them; the
 * change still touches their own access, so the screen asks for an acknowledgement.
 */
export function selfImpact(
  operator: OperatorRoles,
  roles: readonly ConsoleRole[],
  change: AccessChange,
): SelfImpact {
  const byId = new Map(roles.map((role) => [role.id, role.modules]));
  const modulesOf: ModulesOf = (roleId) => byId.get(roleId) ?? [];
  const held = new Set(operator.roleIds);

  switch (change.kind) {
    case 'removeMember': {
      if (change.userId !== operator.userId) {
        return NO_SELF_IMPACT;
      }
      // Listed as a member, so the operator holds the role even if their own roles are stale.
      const before = new Set([...held, change.roleId]);
      return impact(before, without(before, change.roleId), modulesOf, modulesOf);
    }
    case 'deleteRole': {
      if (!held.has(change.roleId)) {
        return NO_SELF_IMPACT;
      }
      return impact(held, without(held, change.roleId), modulesOf, modulesOf);
    }
    case 'updateModules': {
      const next = new Set(change.modules);
      const removesAny = modulesOf(change.roleId).some((module) => !next.has(module));
      if (!held.has(change.roleId) || !removesAny) {
        return NO_SELF_IMPACT;
      }
      const updated: ModulesOf = (roleId) =>
        roleId === change.roleId ? change.modules : modulesOf(roleId);
      return impact(held, held, modulesOf, updated);
    }
    case 'setRoles': {
      const after = new Set(change.after);
      const dropsAny = change.before.some((roleId) => !after.has(roleId));
      if (change.userId !== operator.userId || !dropsAny) {
        return NO_SELF_IMPACT;
      }
      return impact(new Set(change.before), after, modulesOf, modulesOf);
    }
  }
}
