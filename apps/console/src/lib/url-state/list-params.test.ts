import { idSchema, isoDateSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { enumListParam, joinList, schemaListParam, schemaParam } from './list-params';
import { readParams, writeParams } from './params';

const STATUS = enumListParam(['pending', 'fetched', 'failed'] as const);
const SPEC = {
  status: STATUS,
  category: schemaListParam(idSchema),
  from: schemaParam(isoDateSchema),
};

describe('enumListParam', () => {
  it('keeps known values once, in the order given', () => {
    expect(STATUS.parse('failed,pending,failed')).toBe('failed,pending');
    expect(STATUS.split('failed,pending')).toEqual(['failed', 'pending']);
  });

  it('drops unknown values and treats an all-unknown list as absent', () => {
    expect(STATUS.parse('failed,deleted')).toBe('failed');
    expect(STATUS.parse('deleted, ,')).toBeUndefined();
    expect(STATUS.split(undefined)).toEqual([]);
  });
});

describe('schema codecs', () => {
  it('validates each id with the contract schema', () => {
    expect(SPEC.category.parse('abc,not an id,def')).toBe('abc,def');
  });

  it('accepts a single value only when the schema does', () => {
    expect(SPEC.from.parse('2026-09-01')).toBe('2026-09-01');
    expect(SPEC.from.parse('2026-13-01')).toBeUndefined();
  });

  it('round-trips through the URL and resets the page when the selection changes', () => {
    const query = writeParams(SPEC, 'page=3', {
      status: joinList(['pending', 'failed']),
    });
    expect(query).toBe('status=pending%2Cfailed');
    expect(readParams(SPEC, new URLSearchParams(query))).toEqual({ status: 'pending,failed' });
    expect(joinList([])).toBeUndefined();
  });
});
