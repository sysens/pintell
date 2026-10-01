import type { ConsoleModule, Me } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  decideModuleAccess,
  decideShellAccess,
  decideSuperAdminAccess,
  grantedModules,
  homePath,
  toConsoleAccess,
  type ConsoleAccess,
} from './access';

function access(modules: readonly ConsoleModule[], isSuperAdmin = false): ConsoleAccess {
  return { userId: 'user_1', email: 'op@example.com', fullName: 'Operator', modules, isSuperAdmin };
}

describe('toConsoleAccess', () => {
  it('reads the permissions of GET /v1/me', () => {
    const me: Me = {
      user: { id: 'user_1', email: 'op@example.com', fullName: 'Operator', imageUrl: null },
      organization: null,
      quota: null,
      permissions: { consoleModules: ['queues'], isSuperAdmin: false },
    };
    expect(toConsoleAccess(me)).toEqual(access(['queues']));
  });
});

describe('decideModuleAccess (requireModule)', () => {
  it('allows a granted module', () => {
    expect(decideModuleAccess(access(['organizations']), 'organizations')).toEqual({
      kind: 'allow',
    });
  });

  it('names the refused module on the no-access page', () => {
    expect(decideModuleAccess(access(['organizations']), 'system')).toEqual({
      kind: 'redirect',
      to: '/no-access?module=system',
    });
  });

  it('sends an operator without the dashboard to their first screen', () => {
    expect(decideModuleAccess(access(['queues', 'ingestion']), 'dashboard')).toEqual({
      kind: 'redirect',
      to: '/ingestion',
    });
  });

  it('sends an operator without any module to the no-access page', () => {
    for (const consoleModule of ['dashboard', 'organizations'] as const) {
      expect(decideModuleAccess(access([]), consoleModule)).toEqual({
        kind: 'redirect',
        to: '/no-access',
      });
    }
  });

  it('sends an operator holding only a later module to that module’s first screen', () => {
    const onlyExperts = access(['experts']);
    expect(homePath(onlyExperts)).toBe('/experts');
    expect(decideModuleAccess(onlyExperts, 'dashboard')).toEqual({
      kind: 'redirect',
      to: '/experts',
    });
    expect(homePath(access(['audit']))).toBe('/audit');
  });

  it('opens every module to a super-admin, whatever the module list says', () => {
    const admin = access([], true);
    for (const consoleModule of ['dashboard', 'system', 'audit'] as const) {
      expect(decideModuleAccess(admin, consoleModule)).toEqual({ kind: 'allow' });
    }
    expect(grantedModules(admin)).toHaveLength(13);
  });
});

describe('decideShellAccess', () => {
  it('opens the shell for any granted module', () => {
    expect(decideShellAccess(access(['audit']))).toEqual({ kind: 'allow' });
    expect(decideShellAccess(access([], true))).toEqual({ kind: 'allow' });
  });

  it('keeps signed-in users without modules out of the shell', () => {
    expect(decideShellAccess(access([]))).toEqual({ kind: 'redirect', to: '/no-access' });
  });
});

describe('decideSuperAdminAccess', () => {
  it('allows super-admins only', () => {
    expect(decideSuperAdminAccess(access([], true))).toEqual({ kind: 'allow' });
    expect(decideSuperAdminAccess(access(['system']))).toEqual({ kind: 'redirect', to: '/system' });
    expect(decideSuperAdminAccess(access([]))).toEqual({ kind: 'redirect', to: '/no-access' });
  });
});
