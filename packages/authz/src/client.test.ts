import { describe, expect, it, vi } from 'vitest';

import { ensureTenant, writeSchema } from './admin.js';
import { createAuthzFromTransport } from './client.js';
import { AuthzUnavailableError } from './errors.js';
import type { PermifyCallOptions, PermifyTransport } from './transport.js';

class GrpcError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

type CheckCall = PermifyTransport['permission']['check'];

function fakeTransport(check = vi.fn<CheckCall>(() => Promise.resolve({ can: 1 }))) {
  const transport = {
    permission: {
      check,
      lookupEntity: vi.fn<PermifyTransport['permission']['lookupEntity']>(() =>
        Promise.resolve({ entityIds: ['d1', 'd2'], continuousToken: 'next' }),
      ),
      lookupSubject: vi.fn<PermifyTransport['permission']['lookupSubject']>(() =>
        Promise.resolve({ subjectIds: ['u1'], continuousToken: '' }),
      ),
    },
    data: {
      write: vi.fn<PermifyTransport['data']['write']>(() =>
        Promise.resolve({ snapToken: 'snap-a' }),
      ),
      writeRelationships: vi.fn<PermifyTransport['data']['writeRelationships']>(() =>
        Promise.resolve({ snapToken: 'snap-r' }),
      ),
      deleteRelationships: vi.fn<PermifyTransport['data']['deleteRelationships']>(() =>
        Promise.resolve({ snapToken: 'snap-d' }),
      ),
    },
    schema: {
      write: vi.fn<PermifyTransport['schema']['write']>(() =>
        Promise.resolve({ schemaVersion: 'v2' }),
      ),
      list: vi.fn<PermifyTransport['schema']['list']>(() =>
        Promise.resolve({ head: 'v1', continuousToken: '' }),
      ),
    },
    tenancy: {
      create: vi.fn<PermifyTransport['tenancy']['create']>(() => Promise.resolve({})),
      list: vi.fn<PermifyTransport['tenancy']['list']>(() =>
        Promise.resolve({ tenants: [{ id: 't1' }], continuousToken: '' }),
      ),
    },
  };
  return transport;
}

const config = { tenantId: 'pintell', timeoutMs: 1000 };
const organization = { type: 'organization', id: 'org_1' } as const;
const user = { type: 'user', id: 'user_1' } as const;

describe('check', () => {
  it('sends the mapped request under a deadline and reads ALLOWED as true', async () => {
    const transport = fakeTransport();
    const authz = createAuthzFromTransport(transport, config);
    await expect(
      authz.check({ entity: organization, permission: 'use_product', subject: user }),
    ).resolves.toBe(true);
    const [request, options] = transport.permission.check.mock.calls[0] ?? [];
    expect(request).toMatchObject({
      tenantId: 'pintell',
      permission: 'use_product',
      metadata: { depth: 20 },
    });
    expect(options?.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([
    [2, false],
    [0, false],
    [-1, false],
  ])('reads result %i as %s', async (can, expected) => {
    const transport = fakeTransport(vi.fn<CheckCall>(() => Promise.resolve({ can })));
    const authz = createAuthzFromTransport(transport, config);
    await expect(
      authz.check({ entity: organization, permission: 'view', subject: user }),
    ).resolves.toBe(expected);
  });

  it('type-checks permission names against the entity', () => {
    const authz = createAuthzFromTransport(fakeTransport(), config);
    // @ts-expect-error -- `open` is a console_module permission, not an organization one.
    void authz.check({ entity: organization, permission: 'open', subject: user });
  });

  it('maps an outage, a rejection and a timeout to AuthzUnavailableError', async () => {
    const cases: [Error, string, number | null][] = [
      [new GrpcError(14, 'connection refused'), 'unavailable', 14],
      [new GrpcError(3, 'permission not found'), 'rejected', 3],
      [new GrpcError(4, 'deadline'), 'timeout', 4],
      [new Error('socket hang up'), 'unavailable', null],
    ];
    for (const [failure, kind, code] of cases) {
      const transport = fakeTransport(vi.fn<CheckCall>(() => Promise.reject(failure)));
      const authz = createAuthzFromTransport(transport, config);
      const outcome = authz.check({ entity: organization, permission: 'view', subject: user });
      await expect(outcome).rejects.toBeInstanceOf(AuthzUnavailableError);
      await expect(outcome).rejects.toMatchObject({
        operation: 'check',
        failure: kind,
        grpcCode: code,
        cause: failure,
      });
    }
  });

  it('aborts a call that outlives its deadline', async () => {
    const hanging = (_request: object, options?: PermifyCallOptions) =>
      new Promise<{ can: number }>((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => {
          reject(
            options.signal?.reason instanceof Error ? options.signal.reason : new Error('aborted'),
          );
        });
      });
    const transport = fakeTransport(vi.fn(hanging));
    const authz = createAuthzFromTransport(transport, { tenantId: 't1', timeoutMs: 20 });
    await expect(
      authz.check({ entity: organization, permission: 'view', subject: user }),
    ).rejects.toMatchObject({ failure: 'timeout' });
  });

  it('refuses an invalid tenant, depth or timeout', () => {
    const transport = fakeTransport();
    expect(() =>
      createAuthzFromTransport(transport, { tenantId: 'bad tenant', timeoutMs: 10 }),
    ).toThrow(RangeError);
    expect(() => createAuthzFromTransport(transport, { ...config, depth: 2 })).toThrow(RangeError);
    expect(() => createAuthzFromTransport(transport, { ...config, timeoutMs: 0 })).toThrow(
      RangeError,
    );
  });
});

describe('lookups, writes and schema', () => {
  it('returns lookup pages with a null token on the last page', async () => {
    const authz = createAuthzFromTransport(fakeTransport(), config);
    await expect(
      authz.lookupEntityIds({ entityType: 'document', permission: 'view', subject: user }),
    ).resolves.toEqual({ ids: ['d1', 'd2'], continuousToken: 'next' });
    await expect(
      authz.lookupSubjectIds({ entity: organization, permission: 'manage', subjectType: 'user' }),
    ).resolves.toEqual({ ids: ['u1'], continuousToken: null });
  });

  it('writes and deletes relationships and returns snap tokens', async () => {
    const transport = fakeTransport();
    const authz = createAuthzFromTransport(transport, config);
    await expect(
      authz.writeRelationships([{ entity: organization, relation: 'member', subject: user }]),
    ).resolves.toEqual({ snapToken: 'snap-r' });
    expect(transport.data.writeRelationships.mock.calls[0]?.[0]).toMatchObject({
      tenantId: 'pintell',
      tuples: [{ entity: organization, relation: 'member', subject: { ...user, relation: '' } }],
    });
    await expect(
      authz.deleteRelationships({
        entity: { type: 'organization', ids: ['org_1'] },
        relation: 'member',
      }),
    ).resolves.toEqual({ snapToken: 'snap-d' });
  });

  it('writes the confirmed attribute through a data write without tuples', async () => {
    const transport = fakeTransport();
    const authz = createAuthzFromTransport(transport, config);
    await authz.writeAttributes([{ entity: organization, attribute: 'confirmed', value: true }]);
    const request = transport.data.write.mock.calls[0]?.[0];
    expect(request?.tuples).toEqual([]);
    expect(request?.attributes[0]).toMatchObject({ entity: organization, attribute: 'confirmed' });
    await expect(authz.writeAttributes([])).rejects.toThrow(RangeError);
  });

  it('reads the head schema version, null when none was written', async () => {
    const transport = fakeTransport();
    const authz = createAuthzFromTransport(transport, config);
    await expect(authz.readSchemaVersion()).resolves.toBe('v1');
    transport.schema.list.mockResolvedValueOnce({ head: '', continuousToken: '' });
    await expect(authz.readSchemaVersion()).resolves.toBeNull();
  });
});

describe('schema administration', () => {
  it('creates a missing tenant after walking every page', async () => {
    const transport = fakeTransport();
    transport.tenancy.list
      .mockResolvedValueOnce({ tenants: [{ id: 't1' }], continuousToken: 'p2' })
      .mockResolvedValueOnce({ tenants: [{ id: 'staging' }], continuousToken: '' });
    await expect(ensureTenant(transport, 'production', 1000)).resolves.toBe(true);
    expect(transport.tenancy.list).toHaveBeenCalledTimes(2);
    expect(transport.tenancy.create.mock.calls[0]?.[0]).toEqual({
      id: 'production',
      name: 'production',
    });
  });

  it('leaves an existing tenant alone', async () => {
    const transport = fakeTransport();
    await expect(ensureTenant(transport, 't1', 1000)).resolves.toBe(false);
    expect(transport.tenancy.create).not.toHaveBeenCalled();
  });

  it('writes a schema and refuses an empty one', async () => {
    const transport = fakeTransport();
    await expect(writeSchema(transport, 't1', 'entity user {}', 1000)).resolves.toBe('v2');
    await expect(writeSchema(transport, 't1', '  \n', 1000)).rejects.toThrow(RangeError);
    expect(transport.schema.write).toHaveBeenCalledTimes(1);
  });
});
