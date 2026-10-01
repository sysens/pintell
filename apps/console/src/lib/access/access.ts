import { CONSOLE_MODULES, type ConsoleModule, type Me } from '@pintell/contracts';

import { canOpenModule, firstNavHref } from '../nav/filter';
import { NO_ACCESS_PATH, noAccessPath } from './paths';

/** The signed-in operator as the console sees them; read from `GET /v1/me` per request. */
export interface ConsoleAccess {
  readonly userId: string;
  readonly email: string | null;
  readonly fullName: string | null;
  readonly modules: readonly ConsoleModule[];
  readonly isSuperAdmin: boolean;
}

export function toConsoleAccess(me: Me): ConsoleAccess {
  return {
    userId: me.user.id,
    email: me.user.email,
    fullName: me.user.fullName,
    modules: me.permissions.consoleModules,
    isSuperAdmin: me.permissions.isSuperAdmin,
  };
}

/** Modules this operator may open, in contract order; every module for a super-admin. */
export function grantedModules(access: ConsoleAccess): readonly ConsoleModule[] {
  return CONSOLE_MODULES.filter((module) => canOpenModule(access, module));
}

export type AccessDecision =
  { readonly kind: 'allow' } | { readonly kind: 'redirect'; readonly to: string };

const ALLOW: AccessDecision = { kind: 'allow' };

/** Where an operator lands: their first screen, or the no-access page when they have none. */
export function homePath(access: ConsoleAccess): string {
  return firstNavHref(access) ?? NO_ACCESS_PATH;
}

/** The console shell opens for anyone holding at least one module. */
export function decideShellAccess(access: ConsoleAccess): AccessDecision {
  return grantedModules(access).length > 0 ? ALLOW : { kind: 'redirect', to: NO_ACCESS_PATH };
}

/**
 * Whether a screen of `module` renders for this operator. The dashboard is the console's
 * front door, so an operator without it is sent to their first screen instead of being
 * told they lack it; any other missing module leads to the no-access page naming it.
 */
export function decideModuleAccess(access: ConsoleAccess, module: ConsoleModule): AccessDecision {
  if (canOpenModule(access, module)) {
    return ALLOW;
  }
  if (grantedModules(access).length === 0) {
    return { kind: 'redirect', to: NO_ACCESS_PATH };
  }
  if (module === 'dashboard') {
    return { kind: 'redirect', to: homePath(access) };
  }
  return { kind: 'redirect', to: noAccessPath(module) };
}

/** Access management and other platform screens: super-admins only. */
export function decideSuperAdminAccess(access: ConsoleAccess): AccessDecision {
  if (access.isSuperAdmin) {
    return ALLOW;
  }
  return {
    kind: 'redirect',
    to: grantedModules(access).length > 0 ? homePath(access) : NO_ACCESS_PATH,
  };
}
