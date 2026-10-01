import { describe, expect, it } from 'vitest';

import { principalFromClaims } from './principal.js';

const BASE = { sub: 'user_2abc', sid: 'sess_2abc', iat: 1, exp: 2, azp: 'http://localhost:3000' };

describe('principalFromClaims', () => {
  it('reads the active organization from a v2 token (role without prefix)', () => {
    expect(
      principalFromClaims({
        ...BASE,
        v: 2,
        sts: 'active',
        o: { id: 'org_9', rol: 'admin', slg: 'acme' },
      }),
    ).toEqual({
      status: 'active',
      principal: {
        userId: 'user_2abc',
        sessionId: 'sess_2abc',
        organizationId: 'org_9',
        organizationRole: 'admin',
      },
    });
  });

  it('reads a v1 token (org_id / org_role with the org: prefix)', () => {
    const result = principalFromClaims({ ...BASE, org_id: 'org_1', org_role: 'org:admin' });
    expect(result).toMatchObject({
      status: 'active',
      principal: { organizationId: 'org_1', organizationRole: 'admin' },
    });
  });

  it('maps custom Clerk roles to member and no organization to nulls', () => {
    expect(
      principalFromClaims({ ...BASE, o: { id: 'org_1', rol: 'billing_manager' } }),
    ).toMatchObject({ principal: { organizationRole: 'member' } });
    expect(principalFromClaims(BASE)).toMatchObject({
      principal: { organizationId: null, organizationRole: null },
    });
  });

  it('treats a session with pending tasks as pending', () => {
    expect(principalFromClaims({ ...BASE, sts: 'pending' })).toEqual({ status: 'pending' });
  });

  it('rejects payloads without usable subject or session ids', () => {
    expect(principalFromClaims({ sid: 'sess_1' })).toEqual({ status: 'malformed' });
    expect(principalFromClaims({ ...BASE, sub: 'user/../../etc' })).toEqual({
      status: 'malformed',
    });
  });
});
