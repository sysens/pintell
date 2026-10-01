import { describe, expect, it } from 'vitest';

import {
  isAllowed,
  MAX_TUPLES_PER_WRITE,
  toAttribute,
  toCheckRequest,
  toLookupEntityRequest,
  toLookupSubjectRequest,
  toTupleFilter,
  toTuples,
} from './mapping.js';
import type { RelationshipTuple } from './model.js';

describe('request mapping', () => {
  it('maps a check with an empty snap token and schema version', () => {
    const request = toCheckRequest(
      't1',
      {
        entity: { type: 'organization', id: 'org_1' },
        permission: 'use_product',
        subject: { type: 'user', id: 'user_1' },
      },
      20,
    );
    expect(request).toEqual({
      tenantId: 't1',
      metadata: { schemaVersion: '', snapToken: '', depth: 20 },
      entity: { type: 'organization', id: 'org_1' },
      permission: 'use_product',
      subject: { type: 'user', id: 'user_1', relation: '' },
    });
  });

  it('carries a snap token for read-your-writes and a subject relation', () => {
    const request = toCheckRequest(
      't1',
      {
        entity: { type: 'console_module', id: 'queues' },
        permission: 'granted',
        subject: { type: 'console_role', id: 'reviewer', relation: 'member' },
        snapToken: 'snap-9',
      },
      5,
    );
    expect(request.metadata.snapToken).toBe('snap-9');
    expect(request.subject).toEqual({ type: 'console_role', id: 'reviewer', relation: 'member' });
  });

  it('maps lookups with page size and continuation', () => {
    const entities = toLookupEntityRequest(
      't1',
      {
        entityType: 'document',
        permission: 'view',
        subject: { type: 'user', id: 'u1' },
        pageSize: 25,
        continuousToken: 'next',
      },
      20,
    );
    expect(entities).toMatchObject({
      entityType: 'document',
      pageSize: 25,
      continuousToken: 'next',
    });

    const subjects = toLookupSubjectRequest(
      't1',
      { entity: { type: 'organization', id: 'o1' }, permission: 'manage', subjectType: 'user' },
      20,
    );
    expect(subjects).toMatchObject({
      subjectReference: { type: 'user', relation: '' },
      pageSize: 100,
      continuousToken: '',
    });
  });

  it('rejects page sizes Permify would reject', () => {
    const base = {
      entityType: 'document',
      permission: 'view',
      subject: { type: 'user', id: 'u1' },
    } as const;
    expect(() => toLookupEntityRequest('t1', { ...base, pageSize: 0 }, 20)).toThrow(RangeError);
    expect(() => toLookupEntityRequest('t1', { ...base, pageSize: 101 }, 20)).toThrow(RangeError);
  });
});

describe('tuple mapping', () => {
  const tuples: RelationshipTuple[] = [
    {
      entity: { type: 'organization', id: 'o1' },
      relation: 'admin',
      subject: { type: 'user', id: 'u1' },
    },
    {
      entity: { type: 'console_module', id: 'queues' },
      relation: 'granted',
      subject: { type: 'console_role', id: 'reviewer', relation: 'member' },
    },
    {
      entity: { type: 'document', id: 'd1' },
      relation: 'owner',
      subject: { type: 'organization', id: 'o1' },
    },
  ];

  it('maps tuples, filling the empty subject relation', () => {
    expect(toTuples(tuples)).toEqual([
      {
        entity: { type: 'organization', id: 'o1' },
        relation: 'admin',
        subject: { type: 'user', id: 'u1', relation: '' },
      },
      {
        entity: { type: 'console_module', id: 'queues' },
        relation: 'granted',
        subject: { type: 'console_role', id: 'reviewer', relation: 'member' },
      },
      {
        entity: { type: 'document', id: 'd1' },
        relation: 'owner',
        subject: { type: 'organization', id: 'o1', relation: '' },
      },
    ]);
  });

  it('refuses empty and oversized writes before sending anything', () => {
    expect(() => toTuples([])).toThrow(RangeError);
    const first = tuples[0];
    expect(first).toBeDefined();
    if (first !== undefined) {
      expect(() => toTuples(Array.from({ length: MAX_TUPLES_PER_WRITE + 1 }, () => first))).toThrow(
        RangeError,
      );
    }
  });

  it('only allows subjects the schema declares for the relation', () => {
    // @ts-expect-error -- organization#admin takes users, not organizations.
    const wrong: RelationshipTuple = {
      entity: { type: 'organization', id: 'o1' },
      relation: 'admin',
      subject: { type: 'organization', id: 'o2' },
    };
    expect(wrong.relation).toBe('admin');
  });

  it('maps delete filters', () => {
    expect(
      toTupleFilter({
        entity: { type: 'organization', ids: ['o1'] },
        relation: 'member',
        subject: { type: 'user', ids: ['u1'] },
      }),
    ).toEqual({
      entity: { type: 'organization', ids: ['o1'] },
      relation: 'member',
      subject: { type: 'user', ids: ['u1'], relation: '' },
    });
    expect(toTupleFilter({ entity: { type: 'document' } })).toEqual({
      entity: { type: 'document', ids: [] },
      relation: '',
      subject: undefined,
    });
  });
});

describe('attribute and result mapping', () => {
  it('wraps booleans in a BooleanValue Any', () => {
    const confirmed = toAttribute({
      entity: { type: 'organization', id: 'o1' },
      attribute: 'confirmed',
      value: true,
    });
    expect(confirmed.attribute).toBe('confirmed');
    expect(confirmed.value.typeUrl).toBe('type.googleapis.com/base.v1.BooleanValue');
    // Field 1, varint, value 1. `false` is proto3's default and encodes to no bytes.
    expect([...confirmed.value.value]).toEqual([0x08, 0x01]);
    const pending = toAttribute({
      entity: { type: 'organization', id: 'o1' },
      attribute: 'confirmed',
      value: false,
    });
    expect([...pending.value.value]).toEqual([]);
  });

  it('allows only an explicit ALLOWED result', () => {
    expect(isAllowed(1)).toBe(true);
    expect(isAllowed(2)).toBe(false);
    expect(isAllowed(0)).toBe(false);
    expect(isAllowed(-1)).toBe(false);
  });
});
