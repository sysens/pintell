import type { ConsoleUser } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { availableActions } from './user-admin-actions';

function user(overrides: Partial<ConsoleUser> = {}): ConsoleUser {
  return {
    id: 'user_2',
    email: 'aziz@example.com',
    fullName: 'Aziz',
    imageUrl: null,
    isSuperAdmin: false,
    roles: [],
    modules: [],
    lastSignInAt: null,
    deactivatedAt: null,
    createdAt: '2026-08-01T08:00:00.000Z',
    ...overrides,
  };
}

describe('availableActions', () => {
  it('offers super-admin and deactivation for another operator', () => {
    expect(availableActions(user(), 'user_1', 3)).toEqual(['grantSuperAdmin', 'deactivate']);
    expect(availableActions(user({ isSuperAdmin: true }), 'user_1', 3)).toEqual([
      'revokeSuperAdmin',
      'deactivate',
    ]);
  });

  it('never offers the operator what would take their own access away', () => {
    expect(availableActions(user({ id: 'user_1', isSuperAdmin: true }), 'user_1', 3)).toEqual([]);
  });

  it('protects the last super-admin', () => {
    expect(availableActions(user({ isSuperAdmin: true }), 'user_1', 1)).toEqual([]);
  });

  it('offers only reactivation to a deactivated account', () => {
    expect(
      availableActions(user({ deactivatedAt: '2026-09-01T00:00:00.000Z' }), 'user_1', 3),
    ).toEqual(['reactivate']);
  });
});
