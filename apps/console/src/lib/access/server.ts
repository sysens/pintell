import 'server-only';

import { auth } from '@clerk/nextjs/server';
import { ensureError, type ConsoleModule } from '@pintell/contracts';
import { redirect } from 'next/navigation';
import { cache } from 'react';

import { getServerApi } from '../api/server';
import { describeError, type ErrorDescription } from '../api/errors';
import {
  decideModuleAccess,
  decideSuperAdminAccess,
  toConsoleAccess,
  type AccessDecision,
  type ConsoleAccess,
} from './access';

export type AccessResult =
  | { readonly ok: true; readonly access: ConsoleAccess }
  | { readonly ok: false; readonly error: ErrorDescription };

/**
 * Requires a Clerk session (a signed-out visitor is redirected to sign-in), then reads the
 * operator's console permissions once per request (React `cache`). An API failure is
 * returned, not thrown, so the shell can explain it (API down, token refused) in place.
 */
export const loadConsoleAccess = cache(async (): Promise<AccessResult> => {
  await auth.protect();
  const api = await getServerApi();
  try {
    return { ok: true, access: toConsoleAccess(await api.organization.me()) };
  } catch (error) {
    return { ok: false, error: describeError(ensureError(error)) };
  }
});

async function enforce(decide: (access: ConsoleAccess) => AccessDecision): Promise<ConsoleAccess> {
  const result = await loadConsoleAccess();
  if (!result.ok) {
    // The console layout renders the failure instead of any page, so this is unreachable
    // from a page; it keeps a page from rendering without a verified access check.
    throw new Error(`Console access could not be read (${result.error.code ?? 'unknown'})`);
  }
  const decision = decide(result.access);
  if (decision.kind === 'redirect') {
    redirect(decision.to);
  }
  return result.access;
}

/**
 * Gate for a module's page (server component): returns the operator's access when their
 * roles grant `module`, redirects otherwise. Call it first in every console page.
 */
export function requireModule(module: ConsoleModule): Promise<ConsoleAccess> {
  return enforce((access) => decideModuleAccess(access, module));
}

/** Gate for platform screens that no module grants (console roles, members, users). */
export function requireSuperAdmin(): Promise<ConsoleAccess> {
  return enforce(decideSuperAdminAccess);
}
