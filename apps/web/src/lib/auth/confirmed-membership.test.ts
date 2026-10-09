import { ApiRequestError } from '@pintell/api-client';
import type { Me, OrganizationStatus } from '@pintell/contracts';
import { describe, expect, it, vi } from 'vitest';

import { findConfirmedMembership } from './confirmed-membership';

function me(organizationId: string, status: OrganizationStatus): Me {
  return {
    user: { id: 'user_1', email: 'a@example.com', fullName: 'A', imageUrl: null },
    organization: {
      id: organizationId,
      name: `Name of ${organizationId}`,
      slug: null,
      status,
      plan: 'standard',
      role: 'member',
      kind: 'firm',
      createdAt: '2026-09-01T00:00:00Z',
    },
    quota: null,
    permissions: { consoleModules: [], isSuperAdmin: false },
  };
}

function api(statuses: Readonly<Record<string, OrganizationStatus | Error>>) {
  return vi.fn((organizationId: string) => {
    const status = statuses[organizationId];
    if (status === undefined) {
      return Promise.reject(new Error(`unexpected read of ${organizationId}`));
    }
    return status instanceof Error
      ? Promise.reject(status)
      : Promise.resolve(me(organizationId, status));
  });
}

describe('findConfirmedMembership (the access check of a pending account)', () => {
  it('finds the company a new expert already belongs to', async () => {
    const readMe = api({ org_company: 'confirmed' });
    await expect(findConfirmedMembership(['org_company'], readMe, vi.fn())).resolves.toEqual({
      organizationId: 'org_company',
      name: 'Name of org_company',
    });
  });

  it('skips memberships that are pending or rejected and stops at the first confirmed one', async () => {
    const readMe = api({
      org_a: 'pending',
      org_b: 'rejected',
      org_c: 'confirmed',
      org_d: 'confirmed',
    });
    const found = await findConfirmedMembership(
      ['org_a', 'org_b', 'org_c', 'org_d'],
      readMe,
      vi.fn(),
    );
    expect(found?.organizationId).toBe('org_c');
    expect(readMe).toHaveBeenCalledTimes(3);
  });

  it('finds nothing without other memberships, so the session ends as before', async () => {
    const readMe = api({});
    await expect(findConfirmedMembership([], readMe, vi.fn())).resolves.toBeNull();
    expect(readMe).not.toHaveBeenCalled();
  });

  it('reports a failed read and carries on with the next membership', async () => {
    const failure = new ApiRequestError({
      code: 'service_unavailable',
      status: 503,
      message: 'Account sync in progress',
    });
    const onFailure = vi.fn();
    const found = await findConfirmedMembership(
      ['org_a', 'org_b'],
      api({ org_a: failure, org_b: 'confirmed' }),
      onFailure,
    );
    expect(onFailure).toHaveBeenCalledWith(failure);
    expect(found?.organizationId).toBe('org_b');
  });

  it('does not trust an answer about a different organization than the one asked for', async () => {
    const readMe = vi.fn(() => Promise.resolve(me('org_other', 'confirmed')));
    await expect(findConfirmedMembership(['org_a'], readMe, vi.fn())).resolves.toBeNull();
  });
});
