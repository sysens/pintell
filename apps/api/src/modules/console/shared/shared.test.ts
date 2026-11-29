import { describe, expect, it } from 'vitest';

import { toAuditEntry } from '../access/audit-log.service.js';
import { toConsoleUser } from '../access/console-users.service.js';
import { NOW } from '../testing/console-fakes.js';
import { auditEntry } from './actor.js';
import { cursorPage, decodeCursor, encodeCursor } from './cursor.js';
import { isUniqueViolation } from './errors.js';
import { containsPattern, safeHttpUrl } from './sql.js';

const AT = NOW.toISOString();

describe('cursors', () => {
  it('round-trips a position and refuses a tampered cursor with 400', () => {
    const position = { at: '2026-09-24T10:00:00.570181Z', id: '42' };
    expect(decodeCursor(encodeCursor(position))).toEqual(position);
    expect(decodeCursor(undefined)).toBeNull();
    for (const forged of ['not-a-cursor', encodeCursor({ at: '2026-02-30T10:00:00Z', id: '42' })]) {
      expect(() => decodeCursor(forged)).toThrow(
        expect.objectContaining({ code: 'invalid', status: 400 }),
      );
    }
  });

  it('pages with one extra row and points the cursor at the last row shown', () => {
    const rows = [1, 2, 3].map((id) => ({ id: String(id), at: AT }));
    const page = cursorPage(
      rows,
      2,
      (row) => row,
      (row) => row.id,
    );
    expect(page.items).toEqual(['1', '2']);
    expect(decodeCursor(page.nextCursor ?? undefined)).toEqual({ at: AT, id: '2' });
    expect(
      cursorPage(
        rows,
        3,
        (row) => row,
        (row) => row.id,
      ).nextCursor,
    ).toBeNull();
  });
});

describe('audit rows', () => {
  it('carries the request id in the metadata and reads it back for the audit screen', () => {
    const entry = auditEntry(
      { userId: 'user_1', requestId: 'req-9', client: { ip: null, userAgent: null } },
      {
        action: 'console_role.create',
        targetType: 'console_role',
        targetId: 'r1',
        metadata: { name: 'Ops' },
      },
    );
    expect(entry.metadata).toEqual({ name: 'Ops', requestId: 'req-9' });
    expect(
      toAuditEntry({
        id: 7,
        createdAt: NOW,
        cursorAt: AT,
        actorUserId: 'user_1',
        actorName: 'Dilnoza',
        action: entry.action,
        targetType: entry.targetType,
        targetId: 'x'.repeat(200),
        organizationId: null,
        metadata: entry.metadata ?? {},
      }),
    ).toEqual({
      id: '7',
      at: NOW.toISOString(),
      actor: { kind: 'user', id: 'user_1', name: 'Dilnoza' },
      action: 'console_role.create',
      resourceType: 'console_role',
      resourceId: 'x'.repeat(128),
      organizationId: null,
      requestId: 'req-9',
      changes: { name: 'Ops' },
    });
  });

  it('leaves out a stored row the contract cannot show (the caller logs it)', () => {
    const row = {
      id: 8,
      createdAt: NOW,
      cursorAt: AT,
      actorUserId: null,
      actorName: null,
      action: 'sync.trigger2',
      targetType: 'job',
      targetId: null,
      organizationId: null,
      metadata: {},
    };
    expect(toAuditEntry(row)).toBeNull();
    expect(toAuditEntry({ ...row, action: 'sync.trigger' })?.actor.kind).toBe('system');
  });
});

describe('helpers', () => {
  it('escapes LIKE wildcards in search text', () => {
    expect(containsPattern('50%_off\\')).toBe('%50\\%\\_off\\\\%');
  });

  it('only lets http(s) links through', () => {
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl(' https://example.org/a ')).toBe('https://example.org/a');
  });

  it('finds the SQLSTATE behind a Drizzle-wrapped error', () => {
    const driver = Object.assign(new Error('duplicate'), {
      code: '23505',
      constraint_name: 'console_roles_name_key',
    });
    const wrapped = new Error('Failed query', { cause: driver });
    expect(isUniqueViolation(wrapped)).toBe(true);
    expect(isUniqueViolation(wrapped, 'console_roles_name_key')).toBe(true);
    expect(isUniqueViolation(wrapped, 'other')).toBe(false);
    expect(isUniqueViolation(new Error('plain'))).toBe(false);
  });

  it('gives a super-admin every module and others the union of their roles', () => {
    const row = {
      id: 'user_1',
      email: 'ops@pintell.uz',
      fullName: null,
      imageUrl: 'data:image/png;base64,xx',
      lastSeenAt: null,
      deactivatedAt: NOW,
      superAdminRevokedAt: null,
      createdAt: NOW,
    };
    const roles = [
      { userId: 'user_1', roleId: 'r1', name: 'A', modules: ['review' as const] },
      {
        userId: 'user_1',
        roleId: 'r2',
        name: 'B',
        modules: ['dashboard' as const, 'review' as const],
      },
    ];
    expect(toConsoleUser(row, roles, false)).toMatchObject({
      imageUrl: null,
      deactivatedAt: NOW.toISOString(),
      modules: ['dashboard', 'review'],
      roles: [
        { id: 'r1', name: 'A' },
        { id: 'r2', name: 'B' },
      ],
    });
    expect(toConsoleUser(row, [], true).modules).toContain('audit');
  });
});
