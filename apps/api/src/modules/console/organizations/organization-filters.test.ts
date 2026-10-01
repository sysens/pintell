import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { accountTypeCondition } from './organizations.repository.js';

const dialect = new PgDialect({ casing: 'snake_case' });

describe('accountTypeCondition (console organization list)', () => {
  it('finds experts by their individual kind', () => {
    const query = dialect.sqlToQuery(accountTypeCondition('expert'));
    expect(query.sql).toBe('"organizations"."kind" = $1');
    expect(query.params).toEqual(['individual']);
  });

  it('counts every other kind, an undeclared one included, as a company', () => {
    const query = dialect.sqlToQuery(accountTypeCondition('company'));
    expect(query.sql).toBe('("organizations"."kind" is null or "organizations"."kind" <> $1)');
    expect(query.params).toEqual(['individual']);
  });
});
