import { auditListQuerySchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { readParams } from '@/lib/url-state/params';

import {
  AUDIT_PAGE_SIZE,
  AUDIT_PARAMS,
  endOfDay,
  resourceHref,
  startOfDay,
  toAuditQuery,
} from './audit-filters';

const INSTANT_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{2}:\d{2}$/;

describe('audit day bounds', () => {
  it('turns a day into its first and last instant in the operator’s zone, with the offset', () => {
    const from = startOfDay('2026-03-05');
    const to = endOfDay('2026-03-05');
    expect(from).toMatch(INSTANT_WITH_OFFSET);
    expect(from.startsWith('2026-03-05T00:00:00.000')).toBe(true);
    expect(Date.parse(from)).toBe(new Date(2026, 2, 5, 0, 0, 0, 0).getTime());
    expect(to.startsWith('2026-03-05T23:59:59.999')).toBe(true);
    expect(Date.parse(to)).toBe(new Date(2026, 2, 5, 23, 59, 59, 999).getTime());
  });
});

describe('toAuditQuery', () => {
  it('maps every filter and the date range to a query the contract accepts', () => {
    const result = toAuditQuery({
      actorId: 'user_2abc',
      action: 'organization.confirm',
      resourceType: 'organization',
      resourceId: 'org_9',
      organizationId: 'org_9',
      from: '2026-09-01',
      to: '2026-09-24',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.query).toMatchObject({
      actorId: 'user_2abc',
      action: 'organization.confirm',
      resourceType: 'organization',
      resourceId: 'org_9',
      organizationId: 'org_9',
      limit: AUDIT_PAGE_SIZE,
    });
    expect(result.query.from).toBe(startOfDay('2026-09-01'));
    expect(result.query.to).toBe(endOfDay('2026-09-24'));
    expect(auditListQuerySchema.safeParse(result.query).success).toBe(true);
  });

  it('leaves unset filters out of the query (and so out of the cache key)', () => {
    expect(toAuditQuery({ action: 'console_role.grant' })).toEqual({
      ok: true,
      query: { action: 'console_role.grant', limit: AUDIT_PAGE_SIZE },
    });
    expect(toAuditQuery({})).toEqual({ ok: true, query: { limit: AUDIT_PAGE_SIZE } });
  });

  it('accepts a single day and an open-ended range', () => {
    const day = toAuditQuery({ from: '2026-09-24', to: '2026-09-24' });
    expect(day.ok).toBe(true);
    const since = toAuditQuery({ from: '2026-09-24' });
    expect(since).toEqual({
      ok: true,
      query: { from: startOfDay('2026-09-24'), limit: AUDIT_PAGE_SIZE },
    });
  });

  it('blocks a range whose end is before its start', () => {
    expect(toAuditQuery({ from: '2026-09-24', to: '2026-09-23' })).toEqual({
      ok: false,
      reason: 'range',
    });
  });
});

describe('AUDIT_PARAMS', () => {
  it('keeps valid URL values and drops invalid ones', () => {
    const params = new URLSearchParams({
      action: 'organization.confirm',
      actorId: 'not an id',
      resourceType: 'organization',
      from: '2026-13-01',
      to: '2026-09-24',
    });
    expect(readParams(AUDIT_PARAMS, params)).toEqual({
      action: 'organization.confirm',
      resourceType: 'organization',
      to: '2026-09-24',
    });
    expect(readParams(AUDIT_PARAMS, new URLSearchParams({ action: 'Confirm' }))).toEqual({});
  });
});

describe('resourceHref', () => {
  const operator = { modules: ['organizations', 'audit'] as const, isSuperAdmin: false };

  it('links resources to the screens the operator can open', () => {
    expect(resourceHref('organization', 'org 9', operator)).toBe('/organizations/org%209');
    expect(resourceHref('notice', 'OP123', operator)).toBeNull();
    expect(resourceHref('console_role', 'role_1', operator)).toBeNull();
    expect(resourceHref('console_role', 'role_1', { modules: [], isSuperAdmin: true })).toBe(
      '/access/roles/role_1',
    );
    expect(resourceHref('notice_summary', 'OP123', operator)).toBeNull();
    expect(
      resourceHref('notice_summary', 'OP123', { modules: ['review'], isSuperAdmin: false }),
    ).toBe('/review/summaries/OP123');
  });

  it('does not link unknown types, inherited object keys or entries without an id', () => {
    expect(resourceHref('sync', 'run_1', operator)).toBeNull();
    expect(resourceHref('constructor', 'x', operator)).toBeNull();
    expect(resourceHref('organization', null, operator)).toBeNull();
  });
});
