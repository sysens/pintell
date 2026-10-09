import { describe, expect, it } from 'vitest';

import { isLockTimeout } from './run-migrations.js';

// The runs themselves are exercised against PostgreSQL in run-migrations.int.test.ts.

describe('isLockTimeout', () => {
  const timeout = Object.assign(new Error('canceling statement due to lock timeout'), {
    code: '55P03',
  });

  it('recognises the lock_timeout SQLSTATE, also wrapped as drizzle wraps driver errors', () => {
    expect(isLockTimeout(timeout)).toBe(true);
    expect(isLockTimeout(new Error('Failed query: ALTER TABLE …', { cause: timeout }))).toBe(true);
  });

  it('retries nothing else', () => {
    expect(isLockTimeout(Object.assign(new Error('deadlock detected'), { code: '40P01' }))).toBe(
      false,
    );
    expect(isLockTimeout(new Error('relation "notices" does not exist'))).toBe(false);
    expect(isLockTimeout(new Error('a plain-object cause', { cause: { code: '55P03' } }))).toBe(
      false,
    );
  });
});
