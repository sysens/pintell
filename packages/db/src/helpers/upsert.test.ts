import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { requirementKeys } from '../schema/compliance-runs.js';
import { tokenUsage } from '../schema/accounts.js';
import { excluded } from './upsert.js';

const dialect = new PgDialect({ casing: 'snake_case' });

describe('excluded', () => {
  it('references the proposed row by the column’s database name', () => {
    expect(dialect.sqlToQuery(excluded(requirementKeys.labelEn)).sql).toBe('excluded."label_en"');
    expect(dialect.sqlToQuery(excluded(tokenUsage.reservedTokens)).sql).toBe(
      'excluded."reserved_tokens"',
    );
  });
});
