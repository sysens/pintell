import { ensureError } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { readDatabaseUrl } from './env.js';

const SECRET = 's3cr3t-password';

describe('readDatabaseUrl', () => {
  it('returns a valid postgres URL unchanged', () => {
    const url = `postgres://pintell:${SECRET}@localhost:5432/pintell`;
    expect(readDatabaseUrl({ DATABASE_URL: url })).toBe(url);
    expect(readDatabaseUrl({ DATABASE_URL: 'postgresql://db.internal/pintell' })).toBe(
      'postgresql://db.internal/pintell',
    );
  });

  it.each([
    ['missing', {}],
    ['blank', { DATABASE_URL: '   ' }],
    ['not a URL', { DATABASE_URL: `pintell:${SECRET}` }],
    ['wrong scheme', { DATABASE_URL: `mysql://root:${SECRET}@localhost/pintell` }],
    ['no database', { DATABASE_URL: `postgres://root:${SECRET}@localhost:5432/` }],
  ])('rejects a %s value without echoing it', (_label, env) => {
    expect(() => readDatabaseUrl(env)).toThrow(Error);
    try {
      readDatabaseUrl(env);
    } catch (caught) {
      expect(ensureError(caught).message).not.toContain(SECRET);
    }
  });
});
